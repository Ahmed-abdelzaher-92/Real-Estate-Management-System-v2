import React from 'react';

export function Button({ variant = 'navy', size, busy, children, className = '', disabled, ...rest }) {
  return (
    <button className={`btn btn-${variant}${size ? ' btn-' + size : ''} ${className}`} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {busy && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** Label + control + inline error. children is the control; pass id so label and error are wired up. */
export function Field({ id, label, error, help, required, children, className }) {
  return (
    <div className={`field ${className || ''}`}>
      {label && <label htmlFor={id}>{label}{required && <span className="req" aria-hidden="true"> *</span>}</label>}
      {children}
      {help && !error && <span className="help">{help}</span>}
      {error && <span className="err" id={`${id}-err`} role="alert">{error}</span>}
    </div>
  );
}

export function Input({ id, label, error, help, required, className, ...rest }) {
  return (
    <Field id={id} label={label} error={error} help={help} required={required} className={className}>
      <input id={id} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `${id}-err` : undefined} required={false} {...rest} />
    </Field>
  );
}

export function Select({ id, label, error, options, className, ...rest }) {
  return (
    <Field id={id} label={label} error={error} className={className}>
      <select id={id} aria-invalid={error ? 'true' : undefined} {...rest}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </Field>
  );
}

export function Textarea({ id, label, error, help, className, ...rest }) {
  return (
    <Field id={id} label={label} error={error} help={help} className={className}>
      <textarea id={id} aria-invalid={error ? 'true' : undefined} {...rest} />
    </Field>
  );
}
