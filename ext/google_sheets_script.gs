// Google Apps Script – paste into Extensions > Apps Script of your Google Sheet,
// then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  var sheet = SpreadsheetApp.getActiveSheet();
  if (sheet.getLastRow() === 0) sheet.appendRow(data.headers);
  sheet.appendRow(data.row);
  return ContentService.createTextOutput("ok");
}
