# REMS — simple user guide

This is the short guide the System Vision asks for (Supportability: "documentation, a simple user
guide and error logs"). It follows the seven use cases in the use case document.

Start the system with `npm install && npm run seed && npm run build && npm start` and open
http://localhost:3001.

## Accounts to log in with

`npm run seed` creates these accounts (it prints them again when it finishes):

| Role | Email | Password | What you see after logging in |
|------|-------|----------|-------------------------------|
| **Admin** | `admin@rems.app` | `Admin@123` | the admin console: dashboard, transactions, listing approvals, visits, clients, reports, users, activity, notifications, payments |
| **Agent** | `mona@rems.app` | `Agent@123` | the agent workspace: dashboard, properties, register property, received requests, visits, inquiries, clients |
| **Agent** (second one, to test that agents cannot edit each other's listings) | `khaled@rems.app` | `Agent@123` | the same agent workspace |
| **Client** | `ahmed@example.com` | `Client@123` | the client site: home, search, favourites, my requests, my visits, payments, profile |

To get back to a clean demo at any time, run `npm run seed` again: it deletes `db/rems.sqlite` and
rebuilds it with this data. A new sign-up from the site always creates a client account.

---

## 1. A client looking for an apartment (UC1, UC2)

1. **Sign up** from *Sign up* (a new account is always a client) or log in.
2. On the home page write the area, the type and the price range, or open *Search* for more filters
   (rooms, sorting).
3. Open a property to see the photos, the video, the price and the agent's phone.
4. **Book a visit** if you want to see it: pick a date and time. The admin approves the visit and you
   get a notification.
5. **Ask the agent** a question from the same page, or press *Send your question to an agent* in the
   chat assistant.
6. Press **Request to buy**. The request stays *Pending* until the agent accepts it.
7. Follow everything in **My Requests**: waiting for the agent → waiting for the admin → approved or
   rejected, with the reason.
8. When it is approved, open **Contract** to read and print the contract information, and **Payments**
   to see the installment dates. Every payment the office records has a **receipt** you can print.
9. After the purchase, press **Rate your experience** in *My Requests*.

You are reminded automatically: a notification appears 7 days before each installment and when one is
overdue. Set your *preferred area, type and budget* in **Profile** to get better *Suggested for you*.

## 2. An agent adding and updating a property (UC3, UC4, UC5)

1. **Register property**: title, area, type, price, rooms, area in m², description, photos and a video.
2. Save. The listing goes to the admin as **Pending review** and becomes visible to clients only
   after it is approved (the paper gives the admin the approval of the property updates).
3. **Manage Properties**: edit any listing, change its status (available, reserved, sold, rented) or
   delete it (a property with requests cannot be deleted — change its status instead).
4. **Received Requests**: accept or decline a client's purchase request. Accepting creates the
   transaction that the admin decides.
5. **Inquiries**: answer the clients' questions, including the ones that came from the chat assistant.
6. **Visits**: see the visits the admin approved for your properties and mark them as attended.
7. **Clients**: search any client, open his record (requests, purchases, installments, payments,
   visits, ratings) and correct his data. The screen warns you when the phone or the national ID
   already belongs to another client.
8. Use **Import from Excel** to add many properties at once with the template.

## 3. The admin running the office (UC6, UC7)

1. **Listing approvals**: approve or reject the listings the agents add or change. A rejection takes
   a note for the agent.
2. **Visits**: approve or reject the visit requests.
3. **Transactions**: open a transaction, check the price and the client, then approve or reject with a
   note. Approval marks the property *Sold* and creates the contract and the installment plan.
4. **Contract**: from the transaction or the client record, prepare the contract information (terms
   and date) and print it.
5. **Payments**: record a payment for an installment; the client gets a receipt.
6. **Clients**: create accounts for the staff (agent or admin) and correct client data.
7. **Users**: change a role or disable an account.
8. **Reports & Analytics**: properties, clients, payments and ratings, with an Excel export.
9. **Installment reminders** on the dashboard: who is due in the next 7 days or overdue, with a
   WhatsApp link to message the client.
10. **Backups**: download a full backup file and restore one when needed.
11. **Activity Logs**: who did what and when.

---

## Error messages

The system refuses a duplicate email, phone or national ID, an empty required field, a price of zero,
a visit in the past, a second open request for the same property, and a payment on an installment
that is already paid. Every refusal comes with a message in Arabic and English that says what to fix,
and the activity log records the important actions.
