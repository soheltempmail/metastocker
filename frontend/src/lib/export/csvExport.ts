/**
 * Stock marketplace CSV export engine.
 *
 * Produces CSV files for Adobe Stock, Shutterstock, Freepik and a generic
 * stock layout while applying TagGen's generator settings (metadata length
 * limits, comma-separated keywords and single-word keyword enforcement).
 */

import type {
    CsvExportOptions,
    CsvFormatInfo,
    ExportFileItem,
    ExportSettings,
    StockCsvFormat,
} from "./types";

export type {
    CsvExportOptions,
    CsvFormatInfo,
    ExportFileItem,
    ExportSettings,
    StockCsvFormat,
} from "./types";

export const CSV_FORMATS: Record<StockCsvFormat, CsvFormatInfo> = {
    adobe: {
        id: "adobe",
        label: "Adobe Stock CSV",
        description: "Filename, Title, Keywords, Category",
        headers: ["Filename", "Title", "Keywords", "Category"],
        fileSuffix: "adobe-stock",
    },
    shutterstock: {
        id: "shutterstock",
        label: "Shutterstock CSV",
        description: "Filename, Description, Keywords, Categories",
        headers: ["Filename", "Description", "Keywords", "Categories"],
        fileSuffix: "shutterstock",
    },
    freepik: {
        id: "freepik",
        label: "Freepik CSV",
        description: "Filename, Title, Keywords",
        headers: ["Filename", "Title", "Keywords"],
        fileSuffix: "freepik",
    },
    generic: {
        id: "generic",
        label: "Generic CSV",
        description: "Filename, Title, Description, Keywords",
        headers: ["Filename", "Title", "Description", "Keywords"],
        fileSuffix: "generic",
    },
};

export const CSV_FORMAT_LIST: CsvFormatInfo[] = Object.values(CSV_FORMATS);

/** Collapse embedded newlines so each metadata record stays on one CSV row. */
function cleanCell(value: string | undefined): string {
    return (value ?? "").replace(/\r?\n/g, " ").trim();
}

/** Trim and truncate at a word boundary, matching the generator's length limits. */
export function applyLimit(value: string | undefined, limit?: number): string {
    const text = cleanCell(value);
    if (!limit || limit <= 0 || text.length <= limit) return text;

    const clipped = text.slice(0, limit);
    const lastSpace = clipped.lastIndexOf(" ");
    return (lastSpace > 0 ? clipped.slice(0, lastSpace) : clipped).trimEnd();
}

/**
 * Parse, clean and format keywords for export.
 * Keywords are always comma-separated inside the CSV cell.
 */
export function formatKeywords(
    keywords: string | string[] | undefined,
    settings: ExportSettings = {},
    separator = ", "
): string {
    const raw = Array.isArray(keywords)
        ? keywords
        : (keywords ?? "").split(/[,\n]/);

    const singleWordOnly = settings.singleWordKeywords ?? true;
    const limit = settings.keywordsLimit ?? 0;
    const seen = new Set<string>();
    const result: string[] = [];

    for (const entry of raw) {
        const keyword = cleanCell(entry);
        if (!keyword) continue;
        if (singleWordOnly && /\s/.test(keyword)) continue;

        const identity = keyword.toLowerCase();
        if (seen.has(identity)) continue;
        seen.add(identity);
        result.push(keyword);

        if (limit > 0 && result.length >= limit) break;
    }

    return result.join(separator);
}

/** Escape a CSV cell: wrap in quotes and double any embedded quotes. */
function escapeCell(value: string): string {
    return `"${value.replace(/"/g, '""')}"`;
}

function buildRow(
    item: ExportFileItem,
    format: StockCsvFormat,
    settings: ExportSettings,
    keywordSeparator: string
): string[] {
    const filename = cleanCell(item.originalName || item.fileName);
    const title = applyLimit(item.title, settings.titleLimit);
    const description = applyLimit(item.description, settings.descriptionLimit);
    const keywords = formatKeywords(item.keywords, settings, keywordSeparator);
    const category = cleanCell(item.category);
    const categories = cleanCell(item.categories || item.category);

    switch (format) {
        case "adobe":
            return [filename, title, keywords, category];
        case "shutterstock":
            return [filename, description, keywords, categories];
        case "freepik":
            return [filename, title, keywords];
        case "generic":
        default:
            return [filename, title, description, keywords];
    }
}

/** Generate a CSV string for the chosen marketplace format. */
export function generateCSV(
    files: ExportFileItem[],
    options: CsvExportOptions | StockCsvFormat = {}
): string {
    const resolved: CsvExportOptions =
        typeof options === "string" ? { format: options } : options;
    const format = resolved.format ?? "generic";
    const settings = resolved.settings ?? {};
    const keywordSeparator = resolved.keywordSeparator ?? ", ";
    const { headers } = CSV_FORMATS[format];

    const lines = [
        headers.join(","),
        ...files.map((file) =>
            buildRow(file, format, settings, keywordSeparator)
                .map(escapeCell)
                .join(",")
        ),
    ];

    return lines.join("\r\n");
}

export const generateAdobeCSV = (
    files: ExportFileItem[],
    settings: ExportSettings = {}
) => generateCSV(files, { format: "adobe", settings });

export const generateShutterstockCSV = (
    files: ExportFileItem[],
    settings: ExportSettings = {}
) => generateCSV(files, { format: "shutterstock", settings });

export const generateFreepikCSV = (
    files: ExportFileItem[],
    settings: ExportSettings = {}
) => generateCSV(files, { format: "freepik", settings });

export const generateGenericCSV = (
    files: ExportFileItem[],
    settings: ExportSettings = {}
) => generateCSV(files, { format: "generic", settings });

/** Trigger a browser download for a CSV string. */
export function downloadCSV(csvString: string, filename: string): void {
    const blob = new Blob(["\uFEFF", csvString], {
        type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}
