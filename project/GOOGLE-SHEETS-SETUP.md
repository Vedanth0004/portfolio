# Connect the portfolio to Google Sheets

The website can save submitted inquiries to a private Google Sheet. Your computer and the local command window do not need to stay on once the Google web app and website are deployed.

## 1. Prepare the sheet

1. Open https://sheets.google.com and create a blank spreadsheet. Name it Portfolio Inquiries.
2. If you want to keep the rows in `dats.xlsx`, import that file into a new Google spreadsheet first. The local Excel file and Google Sheet are separate copies.
3. Keep the spreadsheet private. Do not share it publicly.

## 2. Set up Apps Script

1. In the Google Sheet, click **Extensions → Apps Script**.
2. Open `google-sheets/Code.gs` in this project using Notepad. Copy all its contents.
3. Replace the default code in the Apps Script editor with the copied code. Save it.
4. Select `setup` in the function dropdown and click **Run**. Review and authorize the requested access for your own script. This creates or checks the `Inquiries` tab.
5. Click **Deploy → New deployment**. Select **Web app** as the type.
6. Choose **Execute as: Me** and **Who has access: Anyone**, if available. Deploy and authorize if prompted. School accounts may restrict public web apps.
7. Copy the **Web app URL** ending in `/exec` from the deployment dialog. Keep the Sheet itself private.

## 3. Connect the site

Open `site-config.js` and paste that URL between the quotes for `googleSheetsUrl`:

```js
window.PORTFOLIO_CONFIG = {
  googleSheetsUrl: 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec',
  inquiryEndpoint: './api/inquiries'
};
```

Save the file. Publish the website files, including `site-config.js`, to GitHub Pages when ready. The `google-sheets` source folder is for setup and does not need to be published. Do not publish `dats.xlsx` or the private `.inquiry-workbook-path` file.

## 4. Verify

Open the published site, submit a test inquiry and check the `Inquiries` tab in Google Sheets. A success message appears only when the script confirms the save. If the browser reports a connection error, check the sheet before retrying, then verify the `/exec` URL and deployment access.

For Excel, use **File → Download → Microsoft Excel (.xlsx)** in Google Sheets. Downloaded copies do not automatically sync to `dats.xlsx` on your PC.

Google Apps Script has usage limits. A public endpoint can receive spam. For high traffic, add stronger abuse protection before relying on it for client inquiries.
