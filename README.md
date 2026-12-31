
# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/bd24af98-9347-4b64-b699-9086196ab2b9

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Contact form

The form on `/contact` posts to `api/contact.js`, a Vercel Function that emails
the enquiry to `CONTACT_TO` and sends the visitor an automatic reply. Edit the
reply text at the top of that file. The required environment variables are listed
in `.env.example`; set them in Vercel and redeploy.

`npm run dev` does not run the function. Test it on a Vercel deployment.
