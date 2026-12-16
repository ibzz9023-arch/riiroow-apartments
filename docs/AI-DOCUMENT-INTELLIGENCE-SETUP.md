# AI Property Document Intelligence

## Backend configuration

Set these variables in the backend runtime (Railway production service or local backend environment):

- `OPENAI_API_KEY` — OpenAI API key. Keep it server-side; never add it to a `VITE_*` variable or commit it to Git.
- `OPENAI_DOCUMENT_MODEL` — optional; defaults to `gpt-4.1-mini`.

The feature does not require a new database table or migration.

## Privacy and behavior

- Only authenticated Admin and Manager sessions can request analysis.
- Manager analysis is blocked for archive categories Invoice, Receipt, Financial Record, and Security Deposit. Admin-only financial data stays Admin-only.
- The backend reads the selected file from its existing private Supabase bucket. The browser never receives a storage path or service-role credential.
- PDF files are uploaded to OpenAI temporarily using the `user_data` purpose, analyzed with Responses API storage disabled, and then deleted from OpenAI in a cleanup step. JPG and PNG files are sent as image input without creating an OpenAI file object.
- Analysis is returned to the current session only. It is not written to Supabase, the document archive, or activity history.
- The 10 MB archive file limit also applies to analysis. Supported types are PDF, JPG, and PNG.
- AI output is an aid, not a verified record or legal/financial determination. Staff must compare extracted facts with the original.

## User workflow

Open Document & Records Management, select a document, and choose **AI analysis**. The result includes a summary, document type, parties, unit reference, dates, amounts, key terms, obligations, potential issues, missing information, and confidence.
