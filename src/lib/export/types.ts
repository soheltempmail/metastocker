import type { GeneratorSettings } from "@/lib/types";

/** Marketplace CSV layouts supported by TagGen. */
export type StockCsvFormat = "adobe" | "shutterstock" | "freepik" | "generic";

/** The subset of generator settings that affects exported metadata. */
export type ExportSettings = Partial<
    Pick<
        GeneratorSettings,
        "titleLimit" | "descriptionLimit" | "keywordsLimit" | "singleWordKeywords"
    >
>;

/** A single row in an exported metadata file. */
export interface ExportFileItem {
    /** Stored/converted file name (e.g. .jpg after an EPS conversion). */
    fileName: string;
    /** Original upload name (e.g. .eps/.ai) when the stored file was converted. */
    originalName?: string;
    title?: string;
    description?: string;
    /** Comma-separated keywords or a pre-split array. */
    keywords?: string | string[];
    /** Adobe Stock category. */
    category?: string;
    /** Shutterstock categories (comma-separated). */
    categories?: string;
}

export interface CsvExportOptions {
    format?: StockCsvFormat;
    settings?: ExportSettings;
    /** Defaults to ", " so tags remain comma-separated inside the CSV cell. */
    keywordSeparator?: string;
}

export interface CsvFormatInfo {
    id: StockCsvFormat;
    label: string;
    description: string;
    headers: string[];
    fileSuffix: string;
}
