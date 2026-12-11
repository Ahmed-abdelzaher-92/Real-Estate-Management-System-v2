import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { propertyApi } from '../../services';
import { useAsync, useBusy } from '../../hooks/useAsync';
import { useUI } from '../../context/UIContext';
import { Button, Input, Select, Textarea } from '../../components/ui/Field';
import { Icon } from '../../components/ui/Icon';
import { ConfirmDialog } from '../../components/ui/Modal';
import { ErrorState, Loading, PageHeader } from '../../components/ui/Display';
import { IMAGE_TYPES, MAX_IMAGE, MAX_VIDEO, VIDEO_TYPES, validate, v } from '../../utils/validators';

const EMPTY = { title: '', location: '', type: 'apartment', price: '', bedrooms: '', bathrooms: '', area_m2: '', description: '' };

export default function PropertyForm({ edit }) {
  const { t, toast, errMsg } = useUI();
  const nav = useNavigate();
  const { id } = useParams();
  const [f, setF] = useState(EMPTY);
  const [errs, setErrs] = useState({});
  const [files, setFiles] = useState([]); // { file, url }
  const [fileErr, setFileErr] = useState('');
  const [existing, setExisting] = useState([]);
  const [existingVideos, setExistingVideos] = useState([]);
  const [vfiles, setVfiles] = useState([]);
  const [videoErr, setVideoErr] = useState('');
  const vinput = useRef(null);
  const [delImg, setDelImg] = useState(null);
  const input = useRef(null);
  const loaded = useAsync(() => (edit ? propertyApi.get(id) : Promise.resolve(null)), [edit, id]);
  useEffect(() => {
    const p = loaded.data;
    if (!p) return;
    setF({ title: p.title, location: p.location, type: p.type, price: p.price, bedrooms: p.bedrooms ?? '', bathrooms: p.bathrooms ?? '', area_m2: p.area_m2 ?? '', description: p.description || '' });
    setExisting(p.images || []);
    setExistingVideos(p.videos || []);
  }, [loaded.data]);
  useEffect(() => () => files.forEach((x) => URL.revokeObjectURL(x.url)), []); // eslint-disable-line
  const pickVideos = (e) => {
    const list = Array.from(e.target.files || []);
    const ok = []; let bad = '';
    for (const file of list) {
      if (!VIDEO_TYPES.includes(file.type)) bad = t.videoType;
      else if (file.size > MAX_VIDEO) bad = t.videoSize;
      else ok.push(file);
    }
    setVideoErr(bad);
    setVfiles((cur) => [...cur, ...ok]);
    e.target.value = '';
  };
  const removeVideo = async (v) => {
    try { await propertyApi.deleteVideo(id, v.id); setExistingVideos((l) => l.filter((x) => x.id !== v.id)); toast.success(t.updated); }
    catch (err) { toast.error(errMsg(err)); }
  };

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const pick = (e) => {
    const list = Array.from(e.target.files || []);
    const ok = []; let bad = '';
    for (const file of list) {
      if (!IMAGE_TYPES.includes(file.type)) bad = t.photoType;
      else if (file.size > MAX_IMAGE) bad = t.photoSize;
      else ok.push({ file, url: URL.createObjectURL(file) });
    }
    setFileErr(bad);
    setFiles((cur) => [...cur, ...ok]);
    e.target.value = '';
  };
  const dropFile = (i) => setFiles((cur) => { URL.revokeObjectURL(cur[i].url); return cur.filter((_, k) => k !== i); });

  const [submit, busy] = useBusy(async (e) => {
    e.preventDefault();
    const ve = validate(f, { title: [v.minLen(3)], location: [v.required], price: [v.price], bedrooms: [v.int(50)], bathrooms: [v.int(50)], area_m2: [v.int(100000)] });
    setErrs(Object.fromEntries(Object.entries(ve).map(([k, key]) => [k, t[key]])));
    if (Object.keys(ve).length) { toast.error(t.fixFields); return; }
    const body = { ...f, price: Number(f.price), bedrooms: f.bedrooms === '' ? null : Number(f.bedrooms), bathrooms: f.bathrooms === '' ? null : Number(f.bathrooms), area_m2: f.area_m2 === '' ? null : Number(f.area_m2) };
    let propId = id;
    try {
      if (edit) await propertyApi.update(id, body);
      else {
        const created = await propertyApi.create(body);
        propId = created.id;
        if (created.similar) toast.error(`${t.similarWarn} (${created.similar.title})`);
      }
    } catch (err) {
      toast.error(errMsg(err));
      setErrs(Object.fromEntries((err.details || []).map((x) => [x.field, x.message])));
      return;
    }
    let failed = 0;
    for (const x of files) { try { await propertyApi.uploadImage(propId, x.file); } catch { failed++; } }
    for (const f of vfiles) { try { await propertyApi.uploadVideo(propId, f); } catch { failed++; } }
    if (failed) { toast.error(t.someUploadsFailed(failed)); if (!edit) { nav(`/agent/edit/${propId}`); return; } }
    else toast.success(edit ? t.pendingReviewMsg : t.pendingReviewMsg);
    nav('/agent/properties');
  });

  const removeImage = async () => {
    try { await propertyApi.deleteImage(id, delImg.id); setExisting((l) => l.filter((x) => x.id !== delImg.id)); toast.success(t.photoDeleted); }
    catch (e) { toast.error(errMsg(e)); }
    setDelImg(null);
  };
  const makeCover = async (im) => {
    try { await propertyApi.coverImage(id, im.id); setExisting((l) => [im, ...l.filter((x) => x.id !== im.id)]); toast.success(t.coverSet); }
    catch (e) { toast.error(errMsg(e)); }
  };

  if (edit && loaded.loading && !loaded.data) return <Loading height={300} />;
  if (edit && loaded.error) return <ErrorState error={loaded.error} onRetry={loaded.reload} />;
  return (
    <>
      <PageHeader crumbs={<Link to="/agent/properties">{t.manageProperties}</Link>} title={edit ? t.editProperty : t.registerTitle} />
      <form className="panel panel-pad" style={{ maxWidth: 820 }} onSubmit={submit} noValidate>
        <div className="form-grid">
          <Input className="full" id="p-title" label={t.title} required maxLength={150} value={f.title} onChange={set('title')} error={errs.title} />
          <Input className="full" id="p-loc" label={t.location} required maxLength={200} value={f.location} onChange={set('location')} error={errs.location} />
          <Select id="p-type" label={t.type} value={f.type} onChange={set('type')} options={[['apartment', t.t_apartment], ['duplex', t.t_duplex], ['studio', t.t_studio], ['villa', t.t_villa]]} />
          <Input id="p-price" label={`${t.price} (${t.egp})`} required inputMode="decimal" value={f.price} onChange={set('price')} error={errs.price} />
          <Input id="p-beds" label={t.beds} inputMode="numeric" value={f.bedrooms} onChange={set('bedrooms')} error={errs.bedrooms} />
          <Input id="p-baths" label={t.baths} inputMode="numeric" value={f.bathrooms} onChange={set('bathrooms')} error={errs.bathrooms} />
          <Input className="full" id="p-area" label={`${t.areaLabel} (${t.area})`} inputMode="numeric" value={f.area_m2} onChange={set('area_m2')} error={errs.area_m2} />
          <Textarea className="full" id="p-desc" label={t.description} rows="4" maxLength={2000} value={f.description} onChange={set('description')} help={`${f.description.length}/2000`} />

          <div className="field full">
            <label>{t.photos}</label>
            {edit && existing.length > 0 && (
              <div className="img-edit">
                {existing.map((im, i) => (
                  <figure key={im.id}>
                    <img src={im.file_path} alt="" />
                    {i === 0 && <span className="cover-tag">{t.cover}</span>}
                    <div className="tools">
                      {i !== 0 ? <button type="button" onClick={() => makeCover(im)} aria-label={t.makeCover} title={t.makeCover}><Icon name="star" size={16} /></button> : <span />}
                      <button type="button" className="del" onClick={() => setDelImg(im)} aria-label={t.delete}><Icon name="trash" size={16} /></button>
                    </div>
                  </figure>
                ))}
              </div>
            )}
            {files.length > 0 && (
              <div className="img-edit">
                {files.map((x, i) => (
                  <figure key={x.url}>
                    <img src={x.url} alt="" />
                    <div className="tools"><span /><button type="button" className="del" onClick={() => dropFile(i)} aria-label={t.remove}><Icon name="close" size={16} /></button></div>
                  </figure>
                ))}
              </div>
            )}
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={pick} className="sr-only" id="p-imgs" />
            <div><Button variant="ghost" type="button" onClick={() => input.current.click()}><Icon name="upload" size={18} /> {t.addPhotos}</Button></div>
            <span className="help">{t.uploadImages}</span>
            {fileErr && <span className="err" role="alert">{fileErr}</span>}
          </div>

          <div className="field full">
            <label>{t.videos}</label>
            {existingVideos.length > 0 && (
              <div className="video-edit">
                {existingVideos.map((v) => (
                  <figure key={v.id}>
                    <video src={v.file_path} controls preload="metadata" />
                    <button type="button" className="del" onClick={() => removeVideo(v)} aria-label={t.delete}><Icon name="trash" size={16} /></button>
                  </figure>
                ))}
              </div>
            )}
            {vfiles.length > 0 && (
              <ul className="mini-list">
                {vfiles.map((f, i) => (
                  <li key={f.name + i}><span><b>{f.name}</b><small>{(f.size / 1048576).toFixed(1)} MB</small></span>
                    <button type="button" className="chat-x" onClick={() => setVfiles((c) => c.filter((_, k) => k !== i))} aria-label={t.remove}><Icon name="close" size={16} /></button></li>
                ))}
              </ul>
            )}
            <input ref={vinput} type="file" accept="video/mp4" multiple onChange={pickVideos} className="sr-only" id="p-vids" />
            <div><Button variant="ghost" type="button" onClick={() => vinput.current.click()}><Icon name="upload" size={18} /> {t.addVideos}</Button></div>
            <span className="help">{t.uploadVideos}</span>
            {videoErr && <span className="err" role="alert">{videoErr}</span>}
          </div>
        </div>
        <div className="form-actions" style={{ marginTop: 24 }}>
          <Button variant="gold" type="submit" busy={busy}>{t.save}</Button>
          <Link className="btn btn-ghost" to="/agent/properties">{t.cancel}</Link>
        </div>
      </form>
      {delImg && <ConfirmDialog tone="bad" title={t.deletePhotoQ} body={t.deletePhotoExplain} yesLabel={t.yesDelete} onYes={removeImage} onClose={() => setDelImg(null)} />}
    </>
  );
}
