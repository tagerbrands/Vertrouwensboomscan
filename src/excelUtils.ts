import * as XLSX from 'xlsx-js-style';
import { Category } from './data';

export interface ScanActionDetail {
  action?: string;
  who?: string;
  owner?: string;
  deadline?: string;
}

export interface ExportScanData {
  participantName: string;
  isEnglish: boolean;
  categories: Category[];
  checkedDoeIk: Record<string, boolean>;
  checkedVergtActie: Record<string, boolean>;
  checkedNietNodig: Record<string, boolean>;
  confidence: Record<string, number>;
  comments: Record<string, string>;
  actionDetails: Record<string, ScanActionDetail>;
}

export interface ParticipantScan {
  id: string;
  fileName: string;
  name: string;
  date: string;
  isEnglish: boolean;
  categoryStats: Record<string, {
    inzetPercentage: number;
    inzetCount: number;
    totalActive: number;
    confidenceScore: number; // 1-5
    confidencePercentage: number; // 0-100%
    comment?: string;
  }>;
  instrumentChoices: Record<string, 'DOEN_WE' | 'VERGT_ACTIE' | 'NIET_NODIG' | 'NONE'>;
  actionDetails: Record<string, ScanActionDetail>;
  agendaOrder?: string[];
  color: string;
}

const PARTICIPANT_COLORS = [
  '#3b82f6', // blue
  '#10b981', // emerald
  '#f59e0b', // amber
  '#8b5cf6', // purple
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#f97316', // orange
  '#6366f1', // indigo
  '#14b8a6', // teal
  '#e11d48', // rose
  '#84cc16', // lime
  '#a855f7', // violet
];

export function getParticipantColor(index: number): string {
  return PARTICIPANT_COLORS[index % PARTICIPANT_COLORS.length];
}

export function getCategoryRgb(id: string): string {
  switch (id) {
    case 'luk-kwaliteit': return 'EF4444'; // rose/red banner as in screenshot
    case 'portfoliocriteria': return 'F97316'; // orange-500
    case 'kaders-procedures': return 'F59E0B'; // amber-500
    case 'organisatie': return '10B981'; // emerald-500
    case 'profiel-examinatoren': return '3B82F6'; // blue-500
    case 'digitale-systemen': return 'A855F7'; // purple-500
    case 'fraudebeleid': return 'D946EF'; // fuchsia-500
    default: return '64748B'; // slate-500
  }
}

export function getCategoryLightRgb(id: string): string {
  switch (id) {
    case 'luk-kwaliteit': return 'FFE4E6'; // pastel rose-100 as in screenshot
    case 'portfoliocriteria': return 'FFEDD5'; // pastel orange-100 as in screenshot
    case 'kaders-procedures': return 'FEF3C7'; // pastel amber-100
    case 'organisatie': return 'D1FAE5'; // pastel emerald-100
    case 'profiel-examinatoren': return 'DBEAFE'; // pastel blue-100
    case 'digitale-systemen': return 'F3E8FF'; // pastel purple-100
    case 'fraudebeleid': return 'FAE8FF'; // pastel fuchsia-100
    default: return 'F1F5F9'; // pastel slate-100
  }
}

/**
 * Creates the first overview tab in the Excel export showing complete information
 * organized per category: confidence, explanation/comment, and an itemized table
 * with status ('doen we', 'vergt actie', 'niet nodig'), owner, and deadline.
 */
function createCategoryOverviewSheet(
  categories: Category[],
  isEnglish: boolean,
  participantName: string,
  displayDate: string,
  checkedDoeIk: Record<string, boolean>,
  checkedVergtActie: Record<string, boolean>,
  checkedNietNodig: Record<string, boolean>,
  confidence: Record<string, number>,
  comments: Record<string, string>,
  actionDetails: Record<string, ScanActionDetail>
): XLSX.WorkSheet {
  const rows: (string | number)[][] = [];
  const merges: XLSX.Range[] = [];
  const rowTypes: {
    type: 'title' | 'subtitle' | 'meta' | 'catHeader' | 'stat' | 'tableHeader' | 'tableRow' | 'empty';
    catId?: string;
    textLength?: number;
    metaRowIndex?: number;
  }[] = [];

  // Row 0: Title - Merged A1:E1 (left-aligned)
  rows.push([
    isEnglish ? "DE VERTROUWENSBOOM: BORGING PER CATEGORIE" : "DE VERTROUWENSBOOM: BORGING PER CATEGORIE",
    "", "", "", ""
  ]);
  rowTypes.push({ type: 'title' });
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } });

  // Row 1: Subtitle - Merged A2:E2 (left-aligned with black bottom underline)
  rows.push([
    isEnglish 
      ? "Overzicht per categorie van vertrouwen, instrumenten, status, toelichting/opmerkingen en actieplanning" 
      : "Overzicht per categorie van vertrouwen, instrumenten, status, toelichting/opmerkingen en actieplanning",
    "", "", "", ""
  ]);
  rowTypes.push({ type: 'subtitle' });
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 4 } });

  // Row 2: Empty separator row
  rows.push(["", "", "", "", ""]);
  rowTypes.push({ type: 'empty' });

  // Row 3: Respondent / Alias (Metadata card row 0)
  rows.push([
    isEnglish ? "Respondent / Alias:" : "Respondent / Alias:",
    participantName || (isEnglish ? "Anonymous" : "Anoniem"),
    "", "", ""
  ]);
  rowTypes.push({ type: 'meta', metaRowIndex: 0 });

  // Row 4: Datum on the row directly under Respondent / Alias (Metadata card row 1)
  rows.push([
    isEnglish ? "Date:" : "Datum:",
    displayDate,
    "", "", ""
  ]);
  rowTypes.push({ type: 'meta', metaRowIndex: 1 });

  // Row 5: Empty separator row before categories
  rows.push(["", "", "", "", ""]);
  rowTypes.push({ type: 'empty' });

  categories.forEach((cat) => {
    const catInstruments = cat.elements.flatMap(e => e.instruments).filter(i => !checkedNietNodig[i.id]);
    const catTotal = catInstruments.length;
    const catDoeIk = catInstruments.filter(i => checkedDoeIk[i.id]).length;
    const inzetPerc = catTotal > 0 ? Math.round((catDoeIk / catTotal) * 100) : 0;
    const confScore = confidence[cat.id] || 0;
    const confPerc = Math.round((confScore / 5) * 100);
    const comment = comments[cat.id] || "";

    // Category Header Banner: e.g. KWALITEIT VAN LEERUITKOMSTEN (LUK)
    const catHeaderRowIndex = rows.length;
    rows.push([cat.name.toUpperCase(), "", "", "", ""]);
    rowTypes.push({ type: 'catHeader', catId: cat.id });
    merges.push({ s: { r: catHeaderRowIndex, c: 0 }, e: { r: catHeaderRowIndex, c: 4 } });

    // Trust
    rows.push([
      isEnglish ? "Trust:" : "Vertrouwen:",
      `${confScore} / 5 (${confPerc}%)`,
      "", "", ""
    ]);
    rowTypes.push({ type: 'stat', catId: cat.id });

    // Use of instruments
    rows.push([
      isEnglish ? "Use of instruments:" : "Inzet instrumentarium:",
      `${inzetPerc}% (${catDoeIk}/${catTotal} ${isEnglish ? "deployed" : "actief ingezet"})`,
      "", "", ""
    ]);
    rowTypes.push({ type: 'stat', catId: cat.id });

    // Comment / Explanation
    rows.push([
      isEnglish ? "Notes / Explanation:" : "Toelichting / Opmerking:",
      comment ? `"${comment}"` : "",
      "", "", ""
    ]);
    rowTypes.push({ type: 'stat', catId: cat.id, textLength: comment.length });

    // Table Header (with A and B merged for Instrument)
    const tableHeaderRowIndex = rows.length;
    rows.push([
      isEnglish ? "Instrument" : "Instrument",
      "",
      isEnglish ? "Status" : "Status",
      isEnglish ? "Responsible (Owner)" : "Verantwoordelijke (Eigenaar)",
      isEnglish ? "Deadline" : "Deadline",
    ]);
    rowTypes.push({ type: 'tableHeader', catId: cat.id });
    merges.push({ s: { r: tableHeaderRowIndex, c: 0 }, e: { r: tableHeaderRowIndex, c: 1 } });

    // Table Rows
    cat.elements.forEach(elem => {
      elem.instruments.forEach(inst => {
        let statusText = isEnglish ? "Not specified" : "Niet ingevuld";
        if (checkedDoeIk[inst.id]) {
          statusText = isEnglish ? "We do this" : "Doen we";
        } else if (checkedVergtActie[inst.id]) {
          statusText = isEnglish ? "Requires action" : "Vergt actie";
        } else if (checkedNietNodig[inst.id]) {
          statusText = isEnglish ? "Not needed" : "Niet nodig";
        }

        const details = (actionDetails[inst.id] || {}) as any;
        const owner = details.who || details.owner || "";
        const deadline = details.deadline || "";

        rows.push([
          elem.name,
          inst.text,
          statusText,
          owner,
          deadline,
        ]);
        const maxLen = Math.max(
          Math.ceil(inst.text.length / 52),
          Math.ceil(elem.name.length / 20),
          Math.ceil(owner.length / 24)
        );
        rowTypes.push({ type: 'tableRow', catId: cat.id, textLength: maxLen });
      });
    });

    // Empty separator row between categories
    rows.push(["", "", "", "", ""]);
    rowTypes.push({ type: 'empty' });
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Border styles matching image
  const blackThin = { style: 'thin', color: { rgb: '000000' } };
  const greyFill = { patternType: 'solid', fgColor: { rgb: 'D9D9D9' } };
  const whiteFill = { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } };

  // Base alignment: wrapText, vertical center, horizontal left
  const baseAlignment = {
    vertical: 'center',
    horizontal: 'left',
    wrapText: true
  };

  // Dimensions to make the entire worksheet white (including padding columns and rows)
  const totalRows = rows.length;
  const styledRowsCount = totalRows + 10;
  const styledColsCount = 15; // columns A through O

  // Apply styling to all cells in the sheet
  for (let r = 0; r < styledRowsCount; r++) {
    const meta = r < totalRows ? (rowTypes[r] || { type: 'empty' }) : { type: 'empty' as const };
    const isCatHeader = meta.type === 'catHeader';
    const catRgb = isCatHeader && meta.catId ? getCategoryRgb(meta.catId) : 'FFFFFF';
    const catLightRgb = meta.catId ? getCategoryLightRgb(meta.catId) : 'FFFFFF';

    for (let c = 0; c < styledColsCount; c++) {
      const cellRef = XLSX.utils.encode_cell({ r, c });
      if (!ws[cellRef]) {
        ws[cellRef] = { t: 's', v: '' };
      }

      if (isCatHeader && c < 5) {
        // Category Header Banner: solid category color with bold white text and black border
        (ws[cellRef] as any).s = {
          fill: { patternType: 'solid', fgColor: { rgb: catRgb } },
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
          alignment: baseAlignment,
          border: {
            top: blackThin,
            bottom: blackThin,
            left: c === 0 ? blackThin : undefined,
            right: c === 4 ? blackThin : undefined
          }
        };
      } else if (meta.type === 'title' && c < 5) {
        (ws[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 12, bold: true, color: { rgb: '000000' } },
          alignment: baseAlignment
        };
      } else if (meta.type === 'subtitle' && c < 5) {
        (ws[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 10, bold: false, color: { rgb: '334155' } },
          alignment: baseAlignment,
          border: {
            bottom: blackThin
          }
        };
      } else if (meta.type === 'meta' && c < 5) {
        const isRespondentRow = meta.metaRowIndex === 0;
        const isDatumRow = meta.metaRowIndex === 1;
        const isBold = c === 0;
        (ws[cellRef] as any).s = {
          fill: greyFill,
          font: { name: 'Calibri', sz: 11, bold: isBold, color: { rgb: '000000' } },
          alignment: baseAlignment,
          border: {
            top: isRespondentRow ? blackThin : undefined,
            bottom: isDatumRow ? blackThin : undefined,
            left: c === 0 ? blackThin : undefined,
            right: c === 4 ? blackThin : undefined
          }
        };
      } else if (meta.type === 'stat' && c < 5) {
        const isBold = c === 0;
        (ws[cellRef] as any).s = {
          fill: { patternType: 'solid', fgColor: { rgb: catLightRgb } },
          font: { name: 'Calibri', sz: 11, bold: isBold, color: { rgb: '000000' } },
          alignment: baseAlignment,
          border: {
            left: c === 0 ? blackThin : undefined,
            right: c === 4 ? blackThin : undefined
          }
        };
      } else if (meta.type === 'tableHeader' && c < 5) {
        (ws[cellRef] as any).s = {
          fill: { patternType: 'solid', fgColor: { rgb: catLightRgb } },
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '000000' } },
          alignment: baseAlignment,
          border: {
            top: blackThin,
            bottom: blackThin,
            left: (c === 0 || c >= 2) ? blackThin : undefined,
            right: (c >= 1) ? blackThin : undefined
          }
        };
      } else if (meta.type === 'tableRow' && c < 5) {
        (ws[cellRef] as any).s = {
          fill: { patternType: 'solid', fgColor: { rgb: catLightRgb } },
          font: { name: 'Calibri', sz: 10.5, bold: false, color: { rgb: '000000' } },
          alignment: baseAlignment,
          border: {
            top: blackThin,
            bottom: blackThin,
            left: blackThin,
            right: blackThin
          }
        };
      } else {
        // All other cells: solid white background
        (ws[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 11, color: { rgb: 'FFFFFF' } },
          alignment: baseAlignment
        };
      }
    }
  }

  // Update sheet reference range to cover the styled white grid
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: styledRowsCount - 1, c: styledColsCount - 1 } });
  ws['!merges'] = merges;
  ws['!cols'] = [
    { wch: 24 }, // A: Instrument (Element naam)
    { wch: 68 }, // B: Tekst van instrument
    { wch: 16 }, // C: Status
    { wch: 30 }, // D: Verantwoordelijke (Eigenaar)
    { wch: 18 }, // E: Deadline
    { wch: 12 }, // F
    { wch: 12 }, // G
    { wch: 12 }, // H
    { wch: 12 }, // I
    { wch: 12 }, // J
  ];

  // Dynamically compute row heights to ensure all text is always fully visible
  ws['!rows'] = rows.map((_, idx) => {
    const meta = rowTypes[idx];
    if (!meta) return { hpt: 20 };
    if (meta.type === 'title') return { hpt: 26 };
    if (meta.type === 'subtitle') return { hpt: 22 };
    if (meta.type === 'catHeader') return { hpt: 26 };
    if (meta.type === 'meta') return { hpt: 22 };
    if (meta.type === 'stat') {
      if (meta.textLength && meta.textLength > 60) {
        const lines = Math.max(1, Math.ceil(meta.textLength / 60));
        return { hpt: Math.max(22, lines * 16 + 8) };
      }
      return { hpt: 22 };
    }
    if (meta.type === 'tableHeader') return { hpt: 22 };
    if (meta.type === 'tableRow') {
      const lines = meta.textLength || 1;
      return { hpt: Math.max(24, lines * 16 + 8) };
    }
    if (meta.type === 'empty') return { hpt: 14 };
    return { hpt: 20 };
  });

  return ws;
}

/**
 * Export a single completed scan to an organized, readable Excel file.
 */
export function exportScanToExcel(data: ExportScanData): void {
  const {
    participantName,
    isEnglish,
    categories,
    checkedDoeIk,
    checkedVergtActie,
    checkedNietNodig,
    confidence,
    comments,
    actionDetails,
  } = data;

  const wb = XLSX.utils.book_new();
  const timestamp = new Date().toISOString();
  const displayDate = new Date().toLocaleString(isEnglish ? 'en-US' : 'nl-NL');

  // Compute summary stats
  const allInstruments = categories.flatMap(c => c.elements.flatMap(e => e.instruments));
  const totalInstruments = allInstruments.length;
  const totalDoeIk = allInstruments.filter(i => checkedDoeIk[i.id]).length;
  const totalVergtActie = allInstruments.filter(i => checkedVergtActie[i.id]).length;
  const totalNietNodig = allInstruments.filter(i => checkedNietNodig[i.id]).length;

  // Sheet 1: Overzicht / Summary
  const overzichtRows: (string | number)[][] = [
    [isEnglish ? "Trust Tree Assurance Analysis" : "De Vertrouwensboom: Borgingsanalyse", ""],
    [isEnglish ? "Respondent / Alias:" : "Respondent / Alias:", participantName || (isEnglish ? "Anonymous" : "Anoniem")],
    [isEnglish ? "Date:" : "Datum:", displayDate],
    [isEnglish ? "Language:" : "Taal:", isEnglish ? "English" : "Nederlands"],
    [],
    [isEnglish ? "OVERALL RESULTS" : "TOTAALOVERZICHT BORGING", ""],
    [isEnglish ? "Total Instruments:" : "Totaal aantal instrumenten:", totalInstruments],
    [isEnglish ? "Deployed ('We do this'):" : "Ingezet ('Doen we'):", totalDoeIk],
    [isEnglish ? "On Agenda ('Requires action'):" : "Op agenda ('Vergt actie'):", totalVergtActie],
    [isEnglish ? "Not needed:" : "Niet nodig:", totalNietNodig],
    [],
    [
      isEnglish ? "Category ID" : "Categorie ID",
      isEnglish ? "Category" : "Categorie",
      isEnglish ? "Use of Instruments (%)" : "Inzet Instrumenten (%)",
      isEnglish ? "Deployed count" : "Aantal ingezet",
      isEnglish ? "Total active" : "Totaal actief",
      isEnglish ? "Trust Score (1-5)" : "Vertrouwen Score (1-5)",
      isEnglish ? "Trust (%)" : "Vertrouwen (%)",
      isEnglish ? "Comments" : "Toelichting / Opmerking",
    ]
  ];

  const categoryStatsJson: Record<string, any> = {};

  categories.forEach(cat => {
    const catInstruments = cat.elements.flatMap(e => e.instruments).filter(i => !checkedNietNodig[i.id]);
    const catTotal = catInstruments.length;
    const catDoeIk = catInstruments.filter(i => checkedDoeIk[i.id]).length;
    const inzetPerc = catTotal > 0 ? Math.round((catDoeIk / catTotal) * 100) : 0;
    const confScore = confidence[cat.id] || 0;
    const confPerc = Math.round((confScore / 5) * 100);
    const comment = comments[cat.id] || "";

    categoryStatsJson[cat.id] = {
      inzetPercentage: inzetPerc,
      inzetCount: catDoeIk,
      totalActive: catTotal,
      confidenceScore: confScore,
      confidencePercentage: confPerc,
      comment,
    };

    overzichtRows.push([
      cat.id,
      cat.name,
      inzetPerc,
      catDoeIk,
      catTotal,
      confScore,
      confPerc,
      comment
    ]);
  });

  const wsOverzicht = XLSX.utils.aoa_to_sheet(overzichtRows);
  // Set column widths
  wsOverzicht['!cols'] = [
    { wch: 24 },
    { wch: 40 },
    { wch: 22 },
    { wch: 16 },
    { wch: 14 },
    { wch: 20 },
    { wch: 16 },
    { wch: 50 },
  ];

  // Sheet 2: Instrumenten / Instruments detail
  const instrumentRows: (string | number)[][] = [
    [
      isEnglish ? "Category ID" : "Categorie ID",
      isEnglish ? "Category" : "Categorie",
      isEnglish ? "Element" : "Element",
      isEnglish ? "Instrument ID" : "Instrument ID",
      isEnglish ? "Instrument Text" : "Instrument Tekst",
      isEnglish ? "Selection" : "Keuze",
      isEnglish ? "Status Code" : "Status Code",
      isEnglish ? "Action" : "Actie",
      isEnglish ? "Responsible (Who)" : "Wie",
      isEnglish ? "Deadline" : "Deadline",
    ]
  ];

  const instrumentChoicesJson: Record<string, string> = {};

  categories.forEach(cat => {
    cat.elements.forEach(elem => {
      elem.instruments.forEach(inst => {
        let choiceText = isEnglish ? "Not specified" : "Niet ingevuld";
        let statusCode = "NONE";

        if (checkedDoeIk[inst.id]) {
          choiceText = isEnglish ? "We do this" : "Doen we";
          statusCode = "DOEN_WE";
        } else if (checkedVergtActie[inst.id]) {
          choiceText = isEnglish ? "Requires action" : "Vergt actie";
          statusCode = "VERGT_ACTIE";
        } else if (checkedNietNodig[inst.id]) {
          choiceText = isEnglish ? "Not needed" : "Niet nodig";
          statusCode = "NIET_NODIG";
        }

        instrumentChoicesJson[inst.id] = statusCode;
        const details = (actionDetails[inst.id] || {}) as any;
        const who = details.who || details.owner || "";
        const action = details.action || "";
        const deadline = details.deadline || "";

        instrumentRows.push([
          cat.id,
          cat.name,
          elem.name,
          inst.id,
          inst.text,
          choiceText,
          statusCode,
          action,
          who,
          deadline,
        ]);
      });
    });
  });

  const wsInstrumenten = XLSX.utils.aoa_to_sheet(instrumentRows);
  wsInstrumenten['!cols'] = [
    { wch: 22 },
    { wch: 32 },
    { wch: 28 },
    { wch: 14 },
    { wch: 60 },
    { wch: 18 },
    { wch: 14 },
    { wch: 35 },
    { wch: 20 },
    { wch: 18 },
  ];

  // Sheet 3: Raw metadata for 100% loss-less parsing
  const rawExportPayload = {
    appName: "Borgingsanalyse Vertrouwensboom",
    version: "2.0",
    participantName: participantName || (isEnglish ? "Anonymous" : "Anoniem"),
    timestamp,
    isEnglish,
    categoryStats: categoryStatsJson,
    instrumentChoices: instrumentChoicesJson,
    actionDetails,
  };

  const wsRaw = XLSX.utils.aoa_to_sheet([
    ["KEY", "VALUE"],
    ["JSON_DATA", JSON.stringify(rawExportPayload)],
    ["PARTICIPANT", participantName || ""],
    ["TIMESTAMP", timestamp],
    ["TOTAL_DOE_IK", totalDoeIk],
    ["TOTAL_VERGT_ACTIE", totalVergtActie],
    ["TOTAL_NIET_NODIG", totalNietNodig],
  ]);

  // Sheet 1: Nieuw eerste tabblad: Borging per Categorie (alles overzichtelijk per categorie)
  const wsCategoryOverview = createCategoryOverviewSheet(
    categories,
    isEnglish,
    participantName,
    displayDate,
    checkedDoeIk,
    checkedVergtActie,
    checkedNietNodig,
    confidence,
    comments,
    actionDetails
  );

  XLSX.utils.book_append_sheet(wb, wsCategoryOverview, isEnglish ? "Assurance per Category" : "Borging per Categorie");
  XLSX.utils.book_append_sheet(wb, wsOverzicht, isEnglish ? "Summary" : "Overzicht");
  XLSX.utils.book_append_sheet(wb, wsInstrumenten, isEnglish ? "Instruments" : "Instrumenten");
  XLSX.utils.book_append_sheet(wb, wsRaw, "RawData");

  // Format file name
  const safeName = (participantName || (isEnglish ? "Scan" : "Scan"))
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .substring(0, 30);
  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `Borgingsanalyse_${safeName}_${dateStr}.xlsx`;

  XLSX.writeFile(wb, fileName);
}

export interface DetailedReportExcelData {
  participantName: string;
  isEnglish: boolean;
  categories: Category[];
  checkedDoeIk: Record<string, boolean>;
  checkedVergtActie: Record<string, boolean>;
  checkedNietNodig: Record<string, boolean>;
  confidence: Record<string, number>;
  comments: Record<string, string>;
  actionDetails: Record<string, ScanActionDetail>;
  agendaOrder?: string[];
}

/**
 * Export a comprehensive, cleanly styled Excel report that contains the exact same information
 * as the PDF report (Theory & Principles, Overview & Results, Agenda, Points of Attention, Full Checklist).
 */
export function exportDetailedReportToExcel(data: DetailedReportExcelData): void {
  const {
    participantName,
    isEnglish,
    categories,
    checkedDoeIk,
    checkedVergtActie,
    checkedNietNodig,
    confidence,
    comments,
    actionDetails,
    agendaOrder = [],
  } = data;

  const wb = XLSX.utils.book_new();
  const timestamp = new Date().toISOString();
  const displayDate = new Date().toLocaleString(isEnglish ? 'en-US' : 'nl-NL');

  // Overall stats
  const allInstruments = categories.flatMap(c => c.elements.flatMap(e => e.instruments));
  const activeInstruments = allInstruments.filter(i => !checkedNietNodig[i.id]);
  const totalDoeIk = allInstruments.filter(i => checkedDoeIk[i.id]).length;
  const totalVergtActie = allInstruments.filter(i => checkedVergtActie[i.id]).length;
  const totalNietNodig = allInstruments.filter(i => checkedNietNodig[i.id]).length;
  const confScores = categories.map(c => confidence[c.id] || 0);
  const avgConf = confScores.length > 0
    ? (confScores.reduce((a, b) => a + b, 0) / confScores.length).toFixed(1)
    : "0.0";

  // -------------------------------------------------------------
  // Sheet 1: Overzicht & Resultaten / Summary & Results
  // -------------------------------------------------------------
  const summaryRows: (string | number)[][] = [
    [isEnglish ? "THE TRUST TREE: QUALITY ASSURANCE ANALYSIS" : "DE VERTROUWENSBOOM: BORGINGSANALYSE", ""],
    [isEnglish ? "A self-scan of the quality assurance instruments" : "Een zelfscan van het borgende instrumentarium", ""],
    [],
    [isEnglish ? "Respondent / Alias:" : "Respondent / Alias:", participantName || (isEnglish ? "Anonymous" : "Anoniem")],
    [isEnglish ? "Export Date:" : "Datum van export:", displayDate],
    [isEnglish ? "Author:" : "Auteur:", "Tim A. Gerbrands"],
    [isEnglish ? "Publication:" : "Publicatie:", "Examens - Tijdschrift voor de toetspraktijk, feb. 2026"],
    [],
    [isEnglish ? "OVERALL ASSURANCE RESULTS" : "TOTAALOVERZICHT BORGING", ""],
    [isEnglish ? "Total active instruments:" : "Totaal aantal actieve instrumenten:", activeInstruments.length],
    [isEnglish ? "Deployed ('We do this'):" : "Ingezet ('Doen we'):", totalDoeIk],
    [isEnglish ? "On agenda ('Requires action'):" : "Op de agenda ('Vergt actie'):", totalVergtActie],
    [isEnglish ? "Not needed (excluded):" : "Niet nodig (buiten beschouwing):", totalNietNodig],
    [isEnglish ? "Average trust level (1-5):" : "Gemiddelde vertrouwensscore (1-5):", `${avgConf} / 5`],
    [],
    [isEnglish ? "LEVEL OF TRUST AND INSTRUMENT DEPLOYMENT PER CATEGORY" : "BORGINGSGRAAD EN VERTROUWEN PER CATEGORIE", ""],
    [
      isEnglish ? "Category ID" : "Categorie ID",
      isEnglish ? "Category Name" : "Categorie Naam",
      isEnglish ? "Deployment (%)" : "Inzet Instrumenten (%)",
      isEnglish ? "Deployed count" : "Aantal ingezet",
      isEnglish ? "Total active" : "Totaal actief",
      isEnglish ? "Trust Score (1-5)" : "Vertrouwen Score (1-5)",
      isEnglish ? "Trust (%)" : "Vertrouwen (%)",
      isEnglish ? "Zone of Trust" : "Zone van Vertrouwen",
      isEnglish ? "Comments & Explanations" : "Toelichting / Opmerking",
    ]
  ];

  const categoryStatsJson: Record<string, any> = {};

  categories.forEach(cat => {
    const catInstruments = cat.elements.flatMap(e => e.instruments).filter(i => !checkedNietNodig[i.id]);
    const catTotal = catInstruments.length;
    const catDoeIk = catInstruments.filter(i => checkedDoeIk[i.id]).length;
    const inzetPerc = catTotal > 0 ? Math.round((catDoeIk / catTotal) * 100) : 0;
    const confScore = confidence[cat.id] || 0;
    const confPerc = Math.round((confScore / 5) * 100);
    const comment = comments[cat.id] || "";

    let zoneName = "";
    if (inzetPerc >= 50 && confPerc >= 50) {
      zoneName = isEnglish ? "1. In Order (High use, High trust)" : "1. Op orde (Veel inzet, hoog vertrouwen)";
    } else if (inzetPerc < 50 && confPerc >= 50) {
      zoneName = isEnglish ? "2. Blind Spots (Low use, High trust)" : "2. Blinde vlekken (Weinig inzet, hoog vertrouwen)";
    } else if (inzetPerc >= 50 && confPerc < 50) {
      zoneName = isEnglish ? "3. Intervene (High use, Low trust)" : "3. Grijp in (Veel inzet, laag vertrouwen)";
    } else {
      zoneName = isEnglish ? "4. Insufficient (Low use, Low trust)" : "4. Onvoldoende (Weinig inzet, laag vertrouwen)";
    }

    categoryStatsJson[cat.id] = {
      inzetPercentage: inzetPerc,
      inzetCount: catDoeIk,
      totalActive: catTotal,
      confidenceScore: confScore,
      confidencePercentage: confPerc,
      comment,
    };

    summaryRows.push([
      cat.id,
      cat.name,
      `${inzetPerc}%`,
      catDoeIk,
      catTotal,
      confScore,
      `${confPerc}%`,
      zoneName,
      comment
    ]);
  });

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 22 },
    { wch: 38 },
    { wch: 22 },
    { wch: 16 },
    { wch: 14 },
    { wch: 22 },
    { wch: 16 },
    { wch: 42 },
    { wch: 55 },
  ];

  // -------------------------------------------------------------
  // Sheet 2: Borgingsagenda / Quality Assurance Agenda
  // -------------------------------------------------------------
  const agendaRows: (string | number)[][] = [
    [isEnglish ? "QUALITY ASSURANCE AGENDA (ACTION REQUIRED)" : "BORGINGSAGENDA (ACTIE VEREIST)", ""],
    [
      isEnglish
        ? "Overview of instruments requiring action, prioritized with assigned owners and deadlines."
        : "Geprioriteerde actielijst van instrumenten waarbij actie vereist is, voorzien van eigenaren en deadlines.",
      ""
    ],
    [],
    [
      isEnglish ? "Priority #" : "Prioriteit #",
      isEnglish ? "Category" : "Categorie",
      isEnglish ? "Element" : "Element",
      isEnglish ? "Instrument ID" : "Instrument ID",
      isEnglish ? "Instrument Description" : "Instrument Tekst",
      isEnglish ? "Responsible Owner" : "Verantwoordelijke (Wie)",
      isEnglish ? "Deadline" : "Deadline",
      isEnglish ? "Action Notes" : "Actie / Notities",
    ]
  ];

  // Compile agenda items
  const agendaItems: Array<{ catName: string; elemName: string; instId: string; instText: string; owner: string; deadline: string; action: string }> = [];
  
  // Follow user order from agendaOrder first, then any other checkedVergtActie
  const addedIds = new Set<string>();
  agendaOrder.forEach(id => {
    if (checkedVergtActie[id]) {
      categories.forEach(cat => {
        cat.elements.forEach(el => {
          const inst = el.instruments.find(i => i.id === id);
          if (inst) {
            const details = (actionDetails[id] || {}) as any;
            agendaItems.push({
              catName: cat.name,
              elemName: el.name,
              instId: inst.id,
              instText: inst.text,
              owner: details.who || details.owner || "",
              deadline: details.deadline || "",
              action: details.action || "",
            });
            addedIds.add(id);
          }
        });
      });
    }
  });

  // Any remaining vergtActie not in agendaOrder
  categories.forEach(cat => {
    cat.elements.forEach(el => {
      el.instruments.forEach(inst => {
        if (checkedVergtActie[inst.id] && !addedIds.has(inst.id)) {
          const details = (actionDetails[inst.id] || {}) as any;
          agendaItems.push({
            catName: cat.name,
            elemName: el.name,
            instId: inst.id,
            instText: inst.text,
            owner: details.who || details.owner || "",
            deadline: details.deadline || "",
            action: details.action || "",
          });
          addedIds.add(inst.id);
        }
      });
    });
  });

  if (agendaItems.length > 0) {
    agendaItems.forEach((item, idx) => {
      agendaRows.push([
        idx + 1,
        item.catName,
        item.elemName,
        item.instId,
        item.instText,
        item.owner,
        item.deadline,
        item.action,
      ]);
    });
  } else {
    agendaRows.push([
      "-",
      isEnglish ? "No action items selected." : "Geen actiepunten geselecteerd.",
      "",
      "",
      "",
      "",
      "",
      ""
    ]);
  }

  const wsAgenda = XLSX.utils.aoa_to_sheet(agendaRows);
  wsAgenda['!cols'] = [
    { wch: 12 },
    { wch: 30 },
    { wch: 28 },
    { wch: 14 },
    { wch: 65 },
    { wch: 24 },
    { wch: 20 },
    { wch: 35 },
  ];

  // -------------------------------------------------------------
  // Sheet 3: Aandachtspunten / Points of Attention
  // -------------------------------------------------------------
  const attentionRows: (string | number)[][] = [
    [isEnglish ? "POINTS OF ATTENTION (NOT DEPLOYED)" : "AANDACHTSPUNTEN (NIET INGEZET)", ""],
    [
      isEnglish
        ? "Instruments that are currently not deployed and have not been marked as 'not needed'."
        : "Instrumenten die momenteel niet worden ingezet en niet als 'niet nodig' zijn gemarkeerd.",
      ""
    ],
    [],
    [
      isEnglish ? "Nr" : "Nr",
      isEnglish ? "Category" : "Categorie",
      isEnglish ? "Element" : "Element",
      isEnglish ? "Instrument ID" : "Instrument ID",
      isEnglish ? "Instrument Description" : "Instrument Tekst",
    ]
  ];

  const attentionItems: Array<{ catName: string; elemName: string; instId: string; instText: string }> = [];
  categories.forEach(cat => {
    cat.elements.forEach(el => {
      el.instruments.forEach(inst => {
        if (!checkedDoeIk[inst.id] && !checkedNietNodig[inst.id]) {
          attentionItems.push({
            catName: cat.name,
            elemName: el.name,
            instId: inst.id,
            instText: inst.text,
          });
        }
      });
    });
  });

  if (attentionItems.length > 0) {
    attentionItems.forEach((item, idx) => {
      attentionRows.push([
        idx + 1,
        item.catName,
        item.elemName,
        item.instId,
        item.instText,
      ]);
    });
  } else {
    attentionRows.push([
      "-",
      isEnglish ? "No points of attention. You deploy all instruments!" : "Geen aandachtspunten. U zet alle instrumenten in!",
      "",
      "",
      ""
    ]);
  }

  const wsAttention = XLSX.utils.aoa_to_sheet(attentionRows);
  wsAttention['!cols'] = [
    { wch: 8 },
    { wch: 32 },
    { wch: 28 },
    { wch: 14 },
    { wch: 70 },
  ];

  // -------------------------------------------------------------
  // Sheet 4: Volledige Zelfscan / Complete Instrument Checklist
  // -------------------------------------------------------------
  const fullChecklistRows: (string | number)[][] = [
    [isEnglish ? "APPENDIX: COMPLETE SELF-SCAN CHECKLIST" : "BIJLAGE: VOLLEDIGE ZELFSCAN VAN HET INSTRUMENTARIUM", ""],
    [
      isEnglish
        ? "Comprehensive overview of all 7 categories, elements, and individual instrument statuses."
        : "Volledig overzicht van alle 7 categorieën, elementen en de status van elk individueel instrument.",
      ""
    ],
    [],
    [
      isEnglish ? "Category" : "Categorie",
      isEnglish ? "Element" : "Element",
      isEnglish ? "Instrument ID" : "Instrument ID",
      isEnglish ? "Instrument Description" : "Instrument Tekst",
      isEnglish ? "Selected Status" : "Keuze / Status",
      isEnglish ? "Status Code" : "Status Code",
      isEnglish ? "Responsible Owner" : "Verantwoordelijke (Wie)",
      isEnglish ? "Deadline" : "Deadline",
    ]
  ];

  const instrumentChoicesJson: Record<string, string> = {};

  categories.forEach(cat => {
    cat.elements.forEach(elem => {
      elem.instruments.forEach(inst => {
        let choiceText = isEnglish ? "Not specified" : "Niet ingevuld";
        let statusCode = "NONE";

        if (checkedDoeIk[inst.id]) {
          choiceText = isEnglish ? "We do this" : "Doen we";
          statusCode = "DOEN_WE";
        } else if (checkedVergtActie[inst.id]) {
          choiceText = isEnglish ? "Requires action" : "Vergt actie";
          statusCode = "VERGT_ACTIE";
        } else if (checkedNietNodig[inst.id]) {
          choiceText = isEnglish ? "Not needed" : "Niet nodig";
          statusCode = "NIET_NODIG";
        }

        instrumentChoicesJson[inst.id] = statusCode;
        const details = (actionDetails[inst.id] || {}) as any;
        const who = details.who || details.owner || "";
        const deadline = details.deadline || "";

        fullChecklistRows.push([
          cat.name,
          elem.name,
          inst.id,
          inst.text,
          choiceText,
          statusCode,
          who,
          deadline,
        ]);
      });
    });
  });

  const wsFull = XLSX.utils.aoa_to_sheet(fullChecklistRows);
  wsFull['!cols'] = [
    { wch: 30 },
    { wch: 30 },
    { wch: 14 },
    { wch: 65 },
    { wch: 20 },
    { wch: 16 },
    { wch: 24 },
    { wch: 18 },
  ];

  // -------------------------------------------------------------
  // Sheet 5: Theorie & Uitgangspunten / Theory & Principles
  // -------------------------------------------------------------
  const theoryRows: (string | number)[][] = [
    [isEnglish ? "THE TRUST TREE: PRINCIPLES AND FRAMEWORK" : "DE VERTROUWENSBOOM: UITGANGSPUNTEN EN BEGRIPPENKADER", ""],
    [],
    [
      isEnglish ? "Core Principles:" : "Uitgangspunten:",
      isEnglish
        ? "The Trust Tree offers Examination Boards a specific and practical overview of assurance instruments for programmatic assessment. It aims to provide inspiration in selecting instruments to achieve an objective representation of the qualities of the educational and assessment system."
        : "De Vertrouwensboom biedt Examencommissies een specifiek en praktisch overzicht van borgingsinstrumenten voor programmatisch toetsen. Het document beoogt examencommissies te voorzien van inspiratie bij de selectie van instrumenten om te komen tot een objectieve weergave van de kwaliteiten van het onderwijs- en toetssysteem. Het helpt grip te houden op kwaliteit, bijsturing te onderbouwen en het verlenen van een graad te onderschrijven."
    ],
    [],
    [
      isEnglish ? "Definition of Assurance:" : "Wat is Borging (WHW context)?:",
      isEnglish
        ? "Assurance is the objective and systematic recording and demonstrable monitoring of the quality of assessment through measures and procedures."
        : "Borgen is het objectief en systematisch vastleggen en aantoonbaar bewaken van de kwaliteit van toetsing door middel van maatregelen en procedures."
    ],
    [
      isEnglish ? "When is Assurance Successful?:" : "Wanneer is Borging succesvol?:",
      isEnglish
        ? "Assurance is successful when the systematic measurement of assessment quality leads to the necessary confidence within the examination board to endorse conferring a degree."
        : "Borging is succesvol als systematische meting van de kwaliteit van toetsing leidt tot het benodigde vertrouwen binnen de examencommissie om het verlenen van een graad te onderschrijven."
    ],
    [
      isEnglish ? "Role of Assurance Instruments:" : "Rol van borgende instrumenten:",
      isEnglish
        ? "Assurance instruments provide an objective representation of the qualities of the educational and assessment system, enabling the examination board to form a reasoned judgment regarding its trust in this system."
        : "Borgende instrumenten bieden een objectieve weergave van de kwaliteiten van het onderwijs- en toetssysteem, zodat de examencommissie een beredeneerd oordeel kan vormen over haar vertrouwen in dit systeem."
    ],
    [],
    [isEnglish ? "THE 4 ZONES OF TRUST (INTERPRETATION MATRIX)" : "DE 4 ZONES VAN VERTROUWEN (INTERPRETATIEMATRIX)", ""],
    [
      isEnglish ? "Zone" : "Zone",
      isEnglish ? "Characteristics" : "Kenmerken",
      isEnglish ? "Description & Strategic Advice" : "Beschrijving en handelingsperspectief",
    ],
    [
      isEnglish ? "1. In Order" : "1. Op orde",
      isEnglish ? "High use (>=50%), High trust (>=50%)" : "Hoge inzet (>=50%), Hoog vertrouwen (>=50%)",
      isEnglish ? "High degree of well-founded confidence. Keep evaluating the toolkit." : "Hoge mate van gefundeerd vertrouwen. Evalueer het instrumentarium doorlopend."
    ],
    [
      isEnglish ? "2. Blind Spots" : "2. Blinde vlekken",
      isEnglish ? "Low use (<50%), High trust (>=50%)" : "Lage inzet (<50%), Hoog vertrouwen (>=50%)",
      isEnglish ? "High risk of misplaced confidence. Better substantiate trust via measurements." : "Hoog risico op ongefundeerd vertrouwen. Onderbouw het vertrouwen beter."
    ],
    [
      isEnglish ? "3. Intervene" : "3. Grijp in",
      isEnglish ? "High use (>=50%), Low trust (<50%)" : "Hoge inzet (>=50%), Laag vertrouwen (<50%)",
      isEnglish ? "Substantiated assurance is at stake. Restore confidence; consider interventions." : "Borging gefundeerd in het geding. Herstel vertrouwen; evt. via ingrijpen."
    ],
    [
      isEnglish ? "4. Insufficient" : "4. Onvoldoende",
      isEnglish ? "Low use (<50%), Low trust (<50%)" : "Lage inzet (<50%), Laag vertrouwen (<50%)",
      isEnglish ? "Insufficient control over assurance. Improve the toolkit to increase trust." : "Onvoldoende grip op borging. Verbeter instrumenten t.b.v. vertrouwen."
    ],
  ];

  const wsTheory = XLSX.utils.aoa_to_sheet(theoryRows);
  wsTheory['!cols'] = [
    { wch: 25 },
    { wch: 40 },
    { wch: 85 },
  ];

  // -------------------------------------------------------------
  // Sheet 6: RawData (Enables lossless compatibility with Group Analysis)
  // -------------------------------------------------------------
  const rawExportPayload = {
    appName: "Borgingsanalyse Vertrouwensboom",
    version: "2.0",
    participantName: participantName || (isEnglish ? "Anonymous" : "Anoniem"),
    timestamp,
    isEnglish,
    categoryStats: categoryStatsJson,
    instrumentChoices: instrumentChoicesJson,
    actionDetails,
    agendaOrder,
  };

  const wsRaw = XLSX.utils.aoa_to_sheet([
    ["KEY", "VALUE"],
    ["JSON_DATA", JSON.stringify(rawExportPayload)],
    ["PARTICIPANT", participantName || ""],
    ["TIMESTAMP", timestamp],
    ["TOTAL_DOE_IK", totalDoeIk],
    ["TOTAL_VERGT_ACTIE", totalVergtActie],
    ["TOTAL_NIET_NODIG", totalNietNodig],
  ]);

  // Sheet 1: Nieuw eerste tabblad: Borging per Categorie (alles overzichtelijk per categorie)
  const wsCategoryOverview = createCategoryOverviewSheet(
    categories,
    isEnglish,
    participantName,
    displayDate,
    checkedDoeIk,
    checkedVergtActie,
    checkedNietNodig,
    confidence,
    comments,
    actionDetails
  );

  // Append all sheets with wsCategoryOverview as first tab
  XLSX.utils.book_append_sheet(wb, wsCategoryOverview, isEnglish ? "Assurance per Category" : "Borging per Categorie");
  XLSX.utils.book_append_sheet(wb, wsSummary, isEnglish ? "Summary & Results" : "Overzicht & Resultaten");
  XLSX.utils.book_append_sheet(wb, wsAgenda, isEnglish ? "Quality Agenda" : "Borgingsagenda");
  XLSX.utils.book_append_sheet(wb, wsAttention, isEnglish ? "Attention Points" : "Aandachtspunten");
  XLSX.utils.book_append_sheet(wb, wsFull, isEnglish ? "Full Checklist" : "Volledige Zelfscan");
  XLSX.utils.book_append_sheet(wb, wsTheory, isEnglish ? "Theory & Principles" : "Uitgangspunten");
  XLSX.utils.book_append_sheet(wb, wsRaw, "RawData");

  // Format file name
  const safeName = (participantName || (isEnglish ? "Report" : "Rapport"))
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .substring(0, 30);
  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = isEnglish ? `TrustTree_Report_${safeName}_${dateStr}.xlsx` : `Borgingsrapport_${safeName}_${dateStr}.xlsx`;

  XLSX.writeFile(wb, fileName);
}

/**
 * Parses an uploaded .xlsx file into ParticipantScan format.
 */
export async function parseExcelScan(file: File, index: number): Promise<ParticipantScan> {
  const data = await file.arrayBuffer();
  const wb = XLSX.read(data, { type: 'array' });

  let participantName = file.name.replace(/\.[^/.]+$/, "").replace(/^Borgingsanalyse_/, "");
  let isEnglish = false;
  let categoryStats: ParticipantScan['categoryStats'] = {};
  let instrumentChoices: ParticipantScan['instrumentChoices'] = {};
  let actionDetails: ParticipantScan['actionDetails'] = {};
  let date = new Date(file.lastModified).toISOString().slice(0, 10);

  // 1. Check if RawData sheet exists (produced by this app)
  if (wb.SheetNames.includes("RawData")) {
    const rawSheet = wb.Sheets["RawData"];
    const rows: any[][] = XLSX.utils.sheet_to_json(rawSheet, { header: 1 });
    const jsonRow = rows.find(r => r[0] === "JSON_DATA");
    if (jsonRow && jsonRow[1]) {
      try {
        const parsed = JSON.parse(jsonRow[1]);
        if (parsed.participantName) participantName = parsed.participantName;
        if (parsed.isEnglish !== undefined) isEnglish = parsed.isEnglish;
        if (parsed.categoryStats) categoryStats = parsed.categoryStats;
        if (parsed.instrumentChoices) instrumentChoices = parsed.instrumentChoices;
        if (parsed.actionDetails) actionDetails = parsed.actionDetails;
        if (parsed.timestamp) date = parsed.timestamp.slice(0, 10);

        return {
          id: `${file.name}-${Date.now()}-${index}`,
          fileName: file.name,
          name: participantName,
          date,
          isEnglish,
          categoryStats,
          instrumentChoices,
          actionDetails,
          agendaOrder: Array.isArray(parsed.agendaOrder) ? parsed.agendaOrder : undefined,
          color: getParticipantColor(index),
        };
      } catch (err) {
        console.warn("Failed to parse RawData JSON from Excel", err);
      }
    }
  }

  // 2. Fallback: Parse Summary / Overzicht and Checklist / Instrumenten sheets
  const overzichtSheet =
    wb.Sheets["Overzicht & Resultaten"] ||
    wb.Sheets["Summary & Results"] ||
    wb.Sheets["Overzicht"] ||
    wb.Sheets["Summary"] ||
    wb.Sheets[wb.SheetNames[0]];

  const parseNumOrPct = (val: any): number => {
    if (typeof val === 'number') return val;
    if (typeof val === 'string') {
      const cleaned = parseFloat(val.replace('%', '').trim());
      return isNaN(cleaned) ? 0 : cleaned;
    }
    return 0;
  };

  if (overzichtSheet) {
    const rows: any[][] = XLSX.utils.sheet_to_json(overzichtSheet, { header: 1 });
    // Try to find participant name
    for (const r of rows) {
      if (r[0] && typeof r[0] === 'string') {
        const text = r[0].toLowerCase();
        if (text.includes("respondent") || text.includes("alias") || text.includes("naam")) {
          if (r[1]) participantName = String(r[1]).trim();
        }
      }
    }

    const categoryIds = [
      "luk-kwaliteit",
      "portfoliocriteria",
      "kaders-procedures",
      "organisatie",
      "profiel-examinatoren",
      "digitale-systemen",
      "fraudebeleid",
    ];

    for (const r of rows) {
      if (!r || !r[0]) continue;
      const firstCell = String(r[0]).trim();
      const matchedCat = categoryIds.find(cid => cid === firstCell);
      if (matchedCat) {
        const confScore = Number(r[5]) || 0;
        const commentVal = r.length >= 9 ? r[8] : r[7];
        categoryStats[matchedCat] = {
          inzetPercentage: parseNumOrPct(r[2]),
          inzetCount: Number(r[3]) || 0,
          totalActive: Number(r[4]) || 0,
          confidenceScore: confScore,
          confidencePercentage: parseNumOrPct(r[6]) || (confScore ? Math.round((confScore / 5) * 100) : 0),
          comment: commentVal ? String(commentVal) : "",
        };
      }
    }
  }

  // Parse Instruments / Checklist sheet
  const instSheet =
    wb.Sheets["Volledige Zelfscan"] ||
    wb.Sheets["Full Checklist"] ||
    wb.Sheets["Instrumenten"] ||
    wb.Sheets["Instruments"] ||
    (wb.SheetNames.length > 1 ? wb.Sheets[wb.SheetNames[1]] : null);

  if (instSheet) {
    const rows: any[][] = XLSX.utils.sheet_to_json(instSheet, { header: 1 });
    const isFullChecklistSheet = wb.Sheets["Volledige Zelfscan"] === instSheet || wb.Sheets["Full Checklist"] === instSheet;
    for (const r of rows) {
      if (!r) continue;
      const instIdCell = r.find((cell: any) => typeof cell === 'string' && /^i\d+$/.test(cell.trim()));
      if (instIdCell) {
        const id = String(instIdCell).trim();
        let status: 'DOEN_WE' | 'VERGT_ACTIE' | 'NIET_NODIG' | 'NONE' = 'NONE';
        const rowStr = r.map(c => String(c).toLowerCase()).join(" ");
        if (rowStr.includes("doen_we") || rowStr.includes("doen we") || rowStr.includes("we do this")) {
          status = 'DOEN_WE';
        } else if (rowStr.includes("vergt_actie") || rowStr.includes("vergt actie") || rowStr.includes("requires action")) {
          status = 'VERGT_ACTIE';
        } else if (rowStr.includes("niet_nodig") || rowStr.includes("niet nodig") || rowStr.includes("not needed")) {
          status = 'NIET_NODIG';
        }
        instrumentChoices[id] = status;

        if (isFullChecklistSheet) {
          if (r[6] || r[7]) {
            actionDetails[id] = {
              who: r[6] ? String(r[6]) : undefined,
              owner: r[6] ? String(r[6]) : undefined,
              deadline: r[7] ? String(r[7]) : undefined,
            };
          }
        } else if (r[7] || r[8] || r[9]) {
          actionDetails[id] = {
            action: r[7] ? String(r[7]) : undefined,
            who: r[8] ? String(r[8]) : undefined,
            owner: r[8] ? String(r[8]) : undefined,
            deadline: r[9] ? String(r[9]) : undefined,
          };
        }
      }
    }
  }

  return {
    id: `${file.name}-${Date.now()}-${index}`,
    fileName: file.name,
    name: participantName,
    date,
    isEnglish,
    categoryStats,
    instrumentChoices,
    actionDetails,
    color: getParticipantColor(index),
  };
}

export interface AgendaExportItem {
  category: { id: string; name: string };
  element: { name: string };
  instrument: { id: string; text: string };
  owner?: string;
  deadline?: string;
}

export interface AandachtspuntExportItem {
  category: { id: string; name: string };
  element: { name: string };
  instrument: { id: string; text: string };
  status?: string;
  vergtActie?: boolean;
  owner?: string;
  deadline?: string;
}

export interface ExportBorgingsagendaExcelData {
  participantName?: string;
  isEnglish: boolean;
  agendaItems: AgendaExportItem[];
  aandachtspuntenItems?: AandachtspuntExportItem[];
}

/**
 * Exports a focused, cleanly styled Excel workbook containing:
 * 1) Tab 1: Borgingsagenda (priorities, owners, deadlines) with col A wide enough for 'Datum van exporteren:'
 * 2) Tab 2: Aandachtspunten (overview of instruments not yet deployed, matching formatting)
 * 3) Tab 3: Informatie (structured card with active origin, author and publication hyperlinks)
 */
export function exportBorgingsagendaToExcel(data: ExportBorgingsagendaExcelData): void {
  const { participantName, isEnglish, agendaItems, aandachtspuntenItems = [] } = data;
  const wb = XLSX.utils.book_new();
  const displayDate = new Date().toLocaleString(isEnglish ? 'en-US' : 'nl-NL');

  const blackThin = { style: 'thin', color: { rgb: '000000' } };
  const greyFill = { patternType: 'solid', fgColor: { rgb: 'D9D9D9' } };
  const whiteFill = { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } };

  const baseAlignment = {
    vertical: 'center',
    horizontal: 'left',
    wrapText: true
  };

  const centerAlignment = {
    vertical: 'center',
    horizontal: 'center',
    wrapText: true
  };

  // -------------------------------------------------------------
  // Sheet 1: Borgingsagenda / Assurance Agenda
  // -------------------------------------------------------------
  const rows1: (string | number)[][] = [];
  const merges1: XLSX.Range[] = [];
  const rowTypes1: {
    type: 'title' | 'subtitle' | 'meta' | 'tableHeader' | 'tableRow' | 'empty';
    catId?: string;
    textLength?: number;
    metaRowIndex?: number;
  }[] = [];

  // Row 0: Title - Merged A1:F1 (left-aligned)
  rows1.push([
    isEnglish ? "Priorities in the Assurance Agenda" : "Prioriteiten in de borgingsagenda",
    "", "", "", "", ""
  ]);
  rowTypes1.push({ type: 'title' });
  merges1.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 5 } });

  // Row 1: Subtitle - Merged A2:F2 (left-aligned with black bottom underline)
  rows1.push([
    isEnglish
      ? "Prioritized action list of instruments requiring action, with assigned owners and deadlines"
      : "Geprioriteerde actielijst van instrumenten waarbij actie vereist is, voorzien van eigenaren en deadlines",
    "", "", "", "", ""
  ]);
  rowTypes1.push({ type: 'subtitle' });
  merges1.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 5 } });

  // Row 2: Empty separator row
  rows1.push(["", "", "", "", "", ""]);
  rowTypes1.push({ type: 'empty' });

  // Row 3: Respondent / Alias (Metadata card row 0)
  rows1.push([
    isEnglish ? "Respondent / Alias:" : "Respondent / Alias:",
    participantName || (isEnglish ? "Anonymous" : "Anoniem"),
    "", "", "", ""
  ]);
  rowTypes1.push({ type: 'meta', metaRowIndex: 0 });

  // Row 4: Datum van exporteren (Metadata card row 1)
  rows1.push([
    isEnglish ? "Export Date:" : "Datum van exporteren:",
    displayDate,
    "", "", "", ""
  ]);
  rowTypes1.push({ type: 'meta', metaRowIndex: 1 });

  // Row 5: Empty separator row
  rows1.push(["", "", "", "", "", ""]);
  rowTypes1.push({ type: 'empty' });

  // Row 6: Table Header
  rows1.push([
    isEnglish ? "Priority #" : "Prioriteit #",
    isEnglish ? "Category" : "Categorie",
    isEnglish ? "Element" : "Element",
    isEnglish ? "Instrument (Action Item)" : "Instrument (Actiepunt)",
    isEnglish ? "Responsible (Owner)" : "Verantwoordelijke (Eigenaar)",
    isEnglish ? "Deadline" : "Deadline",
  ]);
  rowTypes1.push({ type: 'tableHeader' });

  // Table Rows
  if (agendaItems.length > 0) {
    agendaItems.forEach((item, idx) => {
      rows1.push([
        idx + 1,
        item.category.name,
        item.element.name,
        item.instrument.text,
        item.owner || "",
        item.deadline || "",
      ]);
      const maxLen = Math.max(
        Math.ceil((item.instrument.text || "").length / 54),
        Math.ceil((item.element.name || "").length / 22),
        Math.ceil((item.owner || "").length / 24)
      );
      rowTypes1.push({ type: 'tableRow', catId: item.category.id, textLength: maxLen });
    });
  } else {
    rows1.push([
      "-",
      isEnglish ? "No action items selected." : "Geen actiepunten geselecteerd.",
      "", "", "", ""
    ]);
    rowTypes1.push({ type: 'tableRow', textLength: 1 });
  }

  const ws1 = XLSX.utils.aoa_to_sheet(rows1);
  const totalRows1 = rows1.length;
  const styledRowsCount1 = totalRows1 + 10;
  const styledColsCount1 = 15;

  for (let r = 0; r < styledRowsCount1; r++) {
    const meta = r < totalRows1 ? (rowTypes1[r] || { type: 'empty' }) : { type: 'empty' as const };
    const catLightRgb = meta.catId ? getCategoryLightRgb(meta.catId) : 'FFFFFF';

    for (let c = 0; c < styledColsCount1; c++) {
      const cellRef = XLSX.utils.encode_cell({ r, c });
      if (!ws1[cellRef]) {
        ws1[cellRef] = { t: 's', v: '' };
      }

      if (meta.type === 'title' && c < 6) {
        (ws1[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: '000000' } },
          alignment: baseAlignment
        };
      } else if (meta.type === 'subtitle' && c < 6) {
        (ws1[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 10, bold: false, color: { rgb: '334155' } },
          alignment: baseAlignment,
          border: { bottom: blackThin }
        };
      } else if (meta.type === 'meta' && c < 6) {
        const isRespondentRow = meta.metaRowIndex === 0;
        const isDatumRow = meta.metaRowIndex === 1;
        const isBold = c === 0;
        (ws1[cellRef] as any).s = {
          fill: greyFill,
          font: { name: 'Calibri', sz: 11, bold: isBold, color: { rgb: '000000' } },
          alignment: baseAlignment,
          border: {
            top: isRespondentRow ? blackThin : undefined,
            bottom: isDatumRow ? blackThin : undefined,
            left: c === 0 ? blackThin : undefined,
            right: c === 5 ? blackThin : undefined
          }
        };
      } else if (meta.type === 'tableHeader' && c < 6) {
        (ws1[cellRef] as any).s = {
          fill: greyFill,
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '000000' } },
          alignment: c === 0 ? centerAlignment : baseAlignment,
          border: {
            top: blackThin,
            bottom: blackThin,
            left: blackThin,
            right: blackThin
          }
        };
      } else if (meta.type === 'tableRow' && c < 6) {
        const isCategoryCol = c === 1;
        (ws1[cellRef] as any).s = {
          fill: { patternType: 'solid', fgColor: { rgb: catLightRgb } },
          font: { name: 'Calibri', sz: 10.5, bold: isCategoryCol || c === 0, color: { rgb: '000000' } },
          alignment: c === 0 ? centerAlignment : baseAlignment,
          border: {
            top: blackThin,
            bottom: blackThin,
            left: blackThin,
            right: blackThin
          }
        };
      } else {
        (ws1[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 11, color: { rgb: 'FFFFFF' } },
          alignment: baseAlignment
        };
      }
    }
  }

  ws1['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: styledRowsCount1 - 1, c: styledColsCount1 - 1 } });
  ws1['!merges'] = merges1;
  ws1['!cols'] = [
    { wch: 25 }, // A: Prioriteit # (wide enough so "Datum van exporteren:" completely fits in 1 cell!)
    { wch: 32 }, // B: Categorie
    { wch: 26 }, // C: Element
    { wch: 70 }, // D: Instrument (Actiepunt)
    { wch: 28 }, // E: Verantwoordelijke (Eigenaar)
    { wch: 18 }, // F: Deadline
    { wch: 12 }, // G
    { wch: 12 }, // H
  ];

  ws1['!rows'] = rows1.map((_, idx) => {
    const meta = rowTypes1[idx];
    if (!meta) return { hpt: 20 };
    if (meta.type === 'title') return { hpt: 26 };
    if (meta.type === 'subtitle') return { hpt: 22 };
    if (meta.type === 'meta') return { hpt: 22 };
    if (meta.type === 'tableHeader') return { hpt: 24 };
    if (meta.type === 'tableRow') {
      const lines = meta.textLength || 1;
      return { hpt: Math.max(26, lines * 16 + 8) };
    }
    if (meta.type === 'empty') return { hpt: 14 };
    return { hpt: 20 };
  });

  // -------------------------------------------------------------
  // Sheet 2: Aandachtspunten / Points of Attention
  // -------------------------------------------------------------
  const rows2: (string | number)[][] = [];
  const merges2: XLSX.Range[] = [];
  const rowTypes2: {
    type: 'title' | 'subtitle' | 'meta' | 'tableHeader' | 'tableRow' | 'empty';
    catId?: string;
    textLength?: number;
    metaRowIndex?: number;
  }[] = [];

  // Row 0: Title - Merged A1:G1
  rows2.push([
    isEnglish ? "Points of Attention in Quality Assurance" : "Aandachtspunten in de borging",
    "", "", "", "", "", ""
  ]);
  rowTypes2.push({ type: 'title' });
  merges2.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 6 } });

  // Row 1: Subtitle - Merged A2:G2
  rows2.push([
    isEnglish
      ? "Overview of instruments not yet actively deployed (excluding 'Not needed')"
      : "Overzicht van instrumenten die nog niet worden ingezet (excl. 'Niet nodig')",
    "", "", "", "", "", ""
  ]);
  rowTypes2.push({ type: 'subtitle' });
  merges2.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 6 } });

  // Row 2: Empty separator
  rows2.push(["", "", "", "", "", "", ""]);
  rowTypes2.push({ type: 'empty' });

  // Row 3: Respondent / Alias
  rows2.push([
    isEnglish ? "Respondent / Alias:" : "Respondent / Alias:",
    participantName || (isEnglish ? "Anonymous" : "Anoniem"),
    "", "", "", "", ""
  ]);
  rowTypes2.push({ type: 'meta', metaRowIndex: 0 });

  // Row 4: Datum van exporteren
  rows2.push([
    isEnglish ? "Export Date:" : "Datum van exporteren:",
    displayDate,
    "", "", "", "", ""
  ]);
  rowTypes2.push({ type: 'meta', metaRowIndex: 1 });

  // Row 5: Empty separator
  rows2.push(["", "", "", "", "", "", ""]);
  rowTypes2.push({ type: 'empty' });

  // Row 6: Table Header
  rows2.push([
    isEnglish ? "No." : "Nr.",
    isEnglish ? "Category" : "Categorie",
    isEnglish ? "Element" : "Element",
    isEnglish ? "Instrument (Point of Attention)" : "Instrument (Aandachtspunt)",
    isEnglish ? "Status" : "Status",
    isEnglish ? "Responsible (Owner)" : "Verantwoordelijke (Eigenaar)",
    isEnglish ? "Deadline" : "Deadline",
  ]);
  rowTypes2.push({ type: 'tableHeader' });

  // Table rows for Aandachtspunten
  if (aandachtspuntenItems.length > 0) {
    aandachtspuntenItems.forEach((item, idx) => {
      const statusLabel = item.status 
        ? item.status 
        : item.vergtActie 
          ? (isEnglish ? "Requires action" : "Vergt actie")
          : (isEnglish ? "Not yet deployed" : "Nog niet ingezet");

      rows2.push([
        idx + 1,
        item.category.name,
        item.element.name,
        item.instrument.text,
        statusLabel,
        item.owner || "",
        item.deadline || "",
      ]);
      const maxLen = Math.max(
        Math.ceil((item.instrument.text || "").length / 54),
        Math.ceil((item.element.name || "").length / 22),
        Math.ceil((item.owner || "").length / 24)
      );
      rowTypes2.push({ type: 'tableRow', catId: item.category.id, textLength: maxLen });
    });
  } else {
    rows2.push([
      "-",
      isEnglish 
        ? "No points of attention. All instruments are deployed or marked 'Not needed'." 
        : "Geen aandachtspunten. Alle instrumenten worden ingezet of zijn gemarkeerd als 'Niet nodig'.",
      "", "", "", "", ""
    ]);
    rowTypes2.push({ type: 'tableRow', textLength: 1 });
  }

  const ws2 = XLSX.utils.aoa_to_sheet(rows2);
  const totalRows2 = rows2.length;
  const styledRowsCount2 = totalRows2 + 10;
  const styledColsCount2 = 15;

  for (let r = 0; r < styledRowsCount2; r++) {
    const meta = r < totalRows2 ? (rowTypes2[r] || { type: 'empty' }) : { type: 'empty' as const };
    const catLightRgb = meta.catId ? getCategoryLightRgb(meta.catId) : 'FFFFFF';

    for (let c = 0; c < styledColsCount2; c++) {
      const cellRef = XLSX.utils.encode_cell({ r, c });
      if (!ws2[cellRef]) {
        ws2[cellRef] = { t: 's', v: '' };
      }

      if (meta.type === 'title' && c < 7) {
        (ws2[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: '000000' } },
          alignment: baseAlignment
        };
      } else if (meta.type === 'subtitle' && c < 7) {
        (ws2[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 10, bold: false, color: { rgb: '334155' } },
          alignment: baseAlignment,
          border: { bottom: blackThin }
        };
      } else if (meta.type === 'meta' && c < 7) {
        const isRespondentRow = meta.metaRowIndex === 0;
        const isDatumRow = meta.metaRowIndex === 1;
        const isBold = c === 0;
        (ws2[cellRef] as any).s = {
          fill: greyFill,
          font: { name: 'Calibri', sz: 11, bold: isBold, color: { rgb: '000000' } },
          alignment: baseAlignment,
          border: {
            top: isRespondentRow ? blackThin : undefined,
            bottom: isDatumRow ? blackThin : undefined,
            left: c === 0 ? blackThin : undefined,
            right: c === 6 ? blackThin : undefined
          }
        };
      } else if (meta.type === 'tableHeader' && c < 7) {
        (ws2[cellRef] as any).s = {
          fill: greyFill,
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '000000' } },
          alignment: c === 0 ? centerAlignment : baseAlignment,
          border: {
            top: blackThin,
            bottom: blackThin,
            left: blackThin,
            right: blackThin
          }
        };
      } else if (meta.type === 'tableRow' && c < 7) {
        const isCategoryCol = c === 1;
        (ws2[cellRef] as any).s = {
          fill: { patternType: 'solid', fgColor: { rgb: catLightRgb } },
          font: { name: 'Calibri', sz: 10.5, bold: isCategoryCol || c === 0, color: { rgb: '000000' } },
          alignment: c === 0 ? centerAlignment : baseAlignment,
          border: {
            top: blackThin,
            bottom: blackThin,
            left: blackThin,
            right: blackThin
          }
        };
      } else {
        (ws2[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 11, color: { rgb: 'FFFFFF' } },
          alignment: baseAlignment
        };
      }
    }
  }

  ws2['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: styledRowsCount2 - 1, c: styledColsCount2 - 1 } });
  ws2['!merges'] = merges2;
  ws2['!cols'] = [
    { wch: 25 }, // A: Nr. (wide enough so "Datum van exporteren:" completely fits in 1 cell!)
    { wch: 32 }, // B: Categorie
    { wch: 26 }, // C: Element
    { wch: 70 }, // D: Instrument (Aandachtspunt)
    { wch: 18 }, // E: Status
    { wch: 26 }, // F: Verantwoordelijke (Eigenaar)
    { wch: 18 }, // G: Deadline
    { wch: 12 }, // H
  ];

  ws2['!rows'] = rows2.map((_, idx) => {
    const meta = rowTypes2[idx];
    if (!meta) return { hpt: 20 };
    if (meta.type === 'title') return { hpt: 26 };
    if (meta.type === 'subtitle') return { hpt: 22 };
    if (meta.type === 'meta') return { hpt: 22 };
    if (meta.type === 'tableHeader') return { hpt: 24 };
    if (meta.type === 'tableRow') {
      const lines = meta.textLength || 1;
      return { hpt: Math.max(26, lines * 16 + 8) };
    }
    if (meta.type === 'empty') return { hpt: 14 };
    return { hpt: 20 };
  });

  // -------------------------------------------------------------
  // Sheet 3: Informatie & Publicatie (met hyperlinks, zonder dubbele zinnen)
  // -------------------------------------------------------------
  const rows3: (string | number)[][] = [];
  const merges3: XLSX.Range[] = [];

  // Row 0: Title
  rows3.push([
    "De Vertrouwensboom: Borgingsanalyse",
    "", "", "", ""
  ]);
  merges3.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } });

  // Row 1: Subtitle
  rows3.push([
    isEnglish
      ? "About this self-scan and publication references"
      : "Informatie over deze zelfscan en publicatieverwijzingen",
    "", "", "", ""
  ]);
  merges3.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 4 } });

  // Row 2: Empty
  rows3.push(["", "", "", "", ""]);

  // Row 3: Card Header
  rows3.push([
    isEnglish ? "SOURCE, METHODOLOGY & PUBLICATION" : "HERKOMST, METHODIEK & PUBLICATIE",
    "", "", "", ""
  ]);
  merges3.push({ s: { r: 3, c: 0 }, e: { r: 3, c: 4 } });

  // Row 4: Online Zelfscan (with link)
  rows3.push([
    isEnglish ? "Application:" : "Toepassing:",
    "online zelfscan",
    "", "", ""
  ]);
  merges3.push({ s: { r: 4, c: 1 }, e: { r: 4, c: 4 } });

  // Row 5: Auteur (with link)
  rows3.push([
    isEnglish ? "Author:" : "Auteur:",
    "Tim A. Gerbrands",
    "", "", ""
  ]);
  merges3.push({ s: { r: 5, c: 1 }, e: { r: 5, c: 4 } });

  // Row 6: Publicatie (with link)
  rows3.push([
    isEnglish ? "Publication on The Trust Tree:" : "Publicatie over De Vertrouwensboom:",
    "Examens - Tijdschrift voor de toetspraktijk, feb. 2026",
    "", "", ""
  ]);
  merges3.push({ s: { r: 6, c: 1 }, e: { r: 6, c: 4 } });

  const ws3 = XLSX.utils.aoa_to_sheet(rows3);
  const totalRows3 = rows3.length;
  const styledRowsCount3 = totalRows3 + 10;
  const styledColsCount3 = 12;
  const linkBlue = { rgb: '0563C1' };

  for (let r = 0; r < styledRowsCount3; r++) {
    for (let c = 0; c < styledColsCount3; c++) {
      const cellRef = XLSX.utils.encode_cell({ r, c });
      if (!ws3[cellRef]) {
        ws3[cellRef] = { t: 's', v: '' };
      }

      if (r === 0 && c < 5) {
        (ws3[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: '000000' } },
          alignment: baseAlignment
        };
      } else if (r === 1 && c < 5) {
        (ws3[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 10, bold: false, color: { rgb: '334155' } },
          alignment: baseAlignment,
          border: { bottom: blackThin }
        };
      } else if (r === 3 && c < 5) {
        (ws3[cellRef] as any).s = {
          fill: greyFill,
          font: { name: 'Calibri', sz: 11, bold: true, color: { rgb: '000000' } },
          alignment: baseAlignment,
          border: { top: blackThin, bottom: blackThin, left: c === 0 ? blackThin : undefined, right: c === 4 ? blackThin : undefined }
        };
      } else if (r === 4 && c < 5) {
        const isLinkCol = c >= 1;
        if (isLinkCol) {
          (ws3[cellRef] as any).l = { Target: "https://tagerbrands.github.io/Vertrouwensboomscan/", Tooltip: "Online Zelfscan Vertrouwensboom" };
          (ws3[cellRef] as any).f = `HYPERLINK("https://tagerbrands.github.io/Vertrouwensboomscan/", "${isEnglish ? 'online self-scan' : 'online zelfscan'}")`;
        }
        (ws3[cellRef] as any).s = {
          fill: whiteFill,
          font: {
            name: 'Calibri',
            sz: 11,
            bold: c === 0,
            color: isLinkCol ? linkBlue : { rgb: '000000' },
            underline: isLinkCol
          },
          alignment: baseAlignment,
          border: { top: blackThin, bottom: blackThin, left: c === 0 ? blackThin : undefined, right: c === 4 ? blackThin : undefined }
        };
      } else if (r === 5 && c < 5) {
        const isLinkCol = c >= 1;
        if (isLinkCol) {
          (ws3[cellRef] as any).l = { Target: "https://www.linkedin.com/in/tim-gerbrands", Tooltip: "LinkedIn Profiel Tim A. Gerbrands" };
          (ws3[cellRef] as any).f = `HYPERLINK("https://www.linkedin.com/in/tim-gerbrands", "Tim A. Gerbrands")`;
        }
        (ws3[cellRef] as any).s = {
          fill: whiteFill,
          font: {
            name: 'Calibri',
            sz: 11,
            bold: c === 0,
            color: isLinkCol ? linkBlue : { rgb: '000000' },
            underline: isLinkCol
          },
          alignment: baseAlignment,
          border: { top: blackThin, bottom: blackThin, left: c === 0 ? blackThin : undefined, right: c === 4 ? blackThin : undefined }
        };
      } else if (r === 6 && c < 5) {
        const isLinkCol = c >= 1;
        if (isLinkCol) {
          (ws3[cellRef] as any).l = { Target: "https://e-xamens.nl/februari-2026-01/", Tooltip: "Publicatie in Examens Tijdschrift" };
          (ws3[cellRef] as any).f = `HYPERLINK("https://e-xamens.nl/februari-2026-01/", "Examens - Tijdschrift voor de toetspraktijk, feb. 2026")`;
        }
        (ws3[cellRef] as any).s = {
          fill: whiteFill,
          font: {
            name: 'Calibri',
            sz: 11,
            bold: c === 0,
            color: isLinkCol ? linkBlue : { rgb: '000000' },
            underline: isLinkCol
          },
          alignment: baseAlignment,
          border: { top: blackThin, bottom: blackThin, left: c === 0 ? blackThin : undefined, right: c === 4 ? blackThin : undefined }
        };
      } else {
        (ws3[cellRef] as any).s = {
          fill: whiteFill,
          font: { name: 'Calibri', sz: 11, color: { rgb: 'FFFFFF' } },
          alignment: baseAlignment
        };
      }
    }
  }

  ws3['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: styledRowsCount3 - 1, c: styledColsCount3 - 1 } });
  ws3['!merges'] = merges3;
  ws3['!cols'] = [
    { wch: 32 }, // A
    { wch: 22 }, // B
    { wch: 10 }, // C
    { wch: 22 }, // D
    { wch: 16 }, // E
    { wch: 12 }, // F
  ];
  ws3['!rows'] = rows3.map((_, idx) => {
    if (idx === 0) return { hpt: 26 };
    if (idx === 1) return { hpt: 22 };
    if (idx === 2) return { hpt: 14 };
    if (idx === 3) return { hpt: 24 };
    return { hpt: 22 };
  });

  XLSX.utils.book_append_sheet(wb, ws1, isEnglish ? "Assurance Agenda" : "Borgingsagenda");
  XLSX.utils.book_append_sheet(wb, ws2, isEnglish ? "Points of Attention" : "Aandachtspunten");
  XLSX.utils.book_append_sheet(wb, ws3, isEnglish ? "Information" : "Informatie");

  const safeName = (participantName || (isEnglish ? "Agenda" : "Agenda"))
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .substring(0, 30);
  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = isEnglish
    ? `TrustTree_AssuranceAgenda_${safeName}_${dateStr}.xlsx`
    : `Borgingsagenda_${safeName}_${dateStr}.xlsx`;

  XLSX.writeFile(wb, fileName);
}

export interface ExportGroupAnalysisExcelData {
  groupName?: string;
  isEnglish: boolean;
  categories: Category[];
  groupDoeIk: Record<string, boolean>;
  groupVergtActie: Record<string, boolean>;
  groupNietNodig: Record<string, boolean>;
  groupConfidence: Record<string, number>;
  groupCategoryComments: Record<string, string>;
  groupActionDetails: Record<string, { owner?: string; deadline?: string; who?: string; action?: string }>;
  groupAgendaOrder: string[];
  scans?: ParticipantScan[];
}

/**
 * Exports complete Group Analysis data to a multi-sheet Excel file matching the layout and styling
 * of the single scan (Borging per Categorie, Borgingsagenda, Aandachtspunten, Deelnemers, Informatie).
 */
export function exportGroupAnalysisToExcel(data: ExportGroupAnalysisExcelData): void {
  const {
    groupName,
    isEnglish,
    categories,
    groupDoeIk,
    groupVergtActie,
    groupNietNodig,
    groupConfidence,
    groupCategoryComments,
    groupActionDetails,
    groupAgendaOrder,
    scans = [],
  } = data;

  const resolvedName = (groupName && groupName.trim()) 
    ? groupName.trim() 
    : (isEnglish ? "Group Consensus" : "Groepsconsensus");

  // Call exportDetailedReportToExcel which generates:
  // Sheet 1: Borging per Categorie (with full category colors, tables, comments, owners, deadlines)
  // Sheet 2: Borgingsagenda
  // Sheet 3: Aandachtspunten
  // Sheet 4: Volledige Zelfscan
  // Sheet 5: Ruwe Data (Groepsanalyse)
  exportDetailedReportToExcel({
    participantName: resolvedName,
    isEnglish,
    categories,
    checkedDoeIk: groupDoeIk,
    checkedVergtActie: groupVergtActie,
    checkedNietNodig: groupNietNodig,
    confidence: groupConfidence,
    comments: groupCategoryComments,
    actionDetails: groupActionDetails as any,
    agendaOrder: groupAgendaOrder,
  });
}
