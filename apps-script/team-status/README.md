# SPIP Hack 2027: team codes, auto emails and status check

This script runs inside the Google Sheet **"SPIP Hack 2027 Pre-Hack Idea Submission Form (Responses)"**. Here is what it does:

| When | What happens |
| --- | --- |
| A team submits the Pre-Hack form | The team gets a random 6-character code (for example `3FA9C1`). The code goes into **Team ID** on the *Pre-Hack Registration* tab, and an email with the code goes to the team leader straight away. |
| Finance ticks **Paid** on the *Payment* tab | **Verified At** fills in with the time. **Checked By** fills in with their email if it was empty. The status page shows "Confirmed" straight away. |
| Every day at about 8 AM (Bangkok time) | Teams with **Paid** ticked and an empty **Paid Email Sent** get a "payment confirmed" email, and the send time goes into **Paid Email Sent**. Teams with a **Selection** get their result email, once results are released. Unpaid teams never get an email. |
| Someone uses the website's Check status page | They type the team code and the team leader's last name. The page shows only Payment (Confirmed or Being checked) and Selection (Finalist, Not selected or Pending). |

All emails are in English and Thai. They are sent from the account that installs the script, which should be **hackathon@spip.in.th**.

## Setup (about 10 minutes, once)

1. **Give hackathon@spip.in.th edit access.** The sheet's owner clicks Share, adds `hackathon@spip.in.th` as an **Editor**, then clicks Send.
2. **Open the script editor as hackathon@.** Sign in to Google as hackathon@spip.in.th and open the sheet. Then go to **Extensions > Apps Script**.
3. **Paste the code.**
   - Delete everything in `Code.gs`, paste in the contents of [`Code.gs`](Code.gs), and save.
   - Click the gear icon (**Project Settings**) and tick **Show "appsscript.json" manifest file in editor**.
   - Back in the editor, open `appsscript.json`, replace its contents with [`appsscript.json`](appsscript.json), and save.
4. **Run setup.** Reload the sheet. A **SPIP Hack** menu appears at the top. Click **SPIP Hack > 1. Run setup (once)** and allow the permissions Google asks for. Setup does three things:
   - adds **Selection** (dropdown) and **Result Email Sent** to the *Payment* tab, in columns M and N;
   - adds a **Settings** tab;
   - turns on the form-submit, edit and 8 AM triggers.
5. **Publish the status lookup.**
   - In Apps Script, click **Deploy > New deployment**, click the gear icon and choose **Web app**.
   - Set *Execute as*: **Me (hackathon@spip.in.th)** and *Who has access*: **Anyone**. Click Deploy.
   - Copy the **Web app URL** (it ends in `/exec`) and paste it into `STATUS_API_URL` at the top of `js/status.js` on the website. You can also send it to Claude to do.
   - If "Anyone" is missing from the list, the school's Google admin has blocked public web apps. Ask them to allow it for hackathon@, because the website can't reach the script without it.

## Testing before launch

1. Submit the Pre-Hack form once with your own email as the team leader's email. You should get the code email within a minute.
2. On the *Payment* tab, tick **Paid** for that team, then click **SPIP Hack > Send due emails now**. You should get the "payment confirmed" email.
3. On the *Settings* tab, type the test team's code in **Test team IDs**. Then set **Selection** to *Selected* (or *Not selected*) and click **Send due emails now** again. The status page now shows the result for that test team only.
4. Delete the test rows when you're done. Delete them on both the *Pre-Hack Registration* tab and the *Payment* tab, and do it before real teams submit.

## Releasing results

Set every team's **Selection** first. Then tick **Results released** on the *Settings* tab. From that moment, every team sees its result on the status page. The next 8 AM run emails everyone, or you can click **Send due emails now** to send at once.

## Things to know

- **Don't sort or delete rows on the response tab.** The Payment tab lists teams in the same order, and the Paid ticks are typed by hand, so sorting would put them on the wrong team.
- **A team lost its code:** select its row on *Pre-Hack Registration*, then click **SPIP Hack > Resend team code for selected row**.
- **Rows from before the script was installed:** click **SPIP Hack > Give codes to rows without one**.
- **Changing the email wording:** edit the `EMAILS` section at the bottom of `Code.gs`. Change only the text between the quotes.
- **Daily limits:** a Google Workspace account can email 1,500 people a day from a script, and a personal Gmail account 100 ([Google's quota table](https://developers.google.com/apps-script/guides/services/quotas)). About 30 teams is far below either limit.
- **Wrong guesses are limited:** after 8 wrong last names for one code, that code is locked for 10 minutes.
