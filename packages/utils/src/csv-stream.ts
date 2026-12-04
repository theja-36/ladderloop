/**
 * Incremental RFC 4180 CSV reader: feed it text in chunks and it hands back every record that is complete. It keeps
 * only the unfinished record in memory, so a file of any size can be read from a stream. Quoted fields, doubled quotes
 * and line breaks inside quotes are handled; no other dialect is guessed.
 */
export class CsvStream {
	private row: string[] = [];
	private field = "";
	private quoted = false;
	/** Inside quotes and just saw a quote: it closes the field unless the next character is another quote. */
	private quoteSeen = false;
	private afterCr = false;
	private first = true;

	/** Returns the records finished by this chunk. Blank lines are skipped. */
	push(chunk: string): string[][] {
		let text = chunk;
		if (this.first && text.length > 0) {
			this.first = false;
			text = text.replace(/^﻿/, "");
		}
		const done: string[][] = [];
		const endRow = () => {
			this.row.push(this.field);
			this.field = "";
			if (this.row.some((cell) => cell.trim() !== "")) done.push(this.row);
			this.row = [];
		};
		for (const char of text) {
			if (this.quoteSeen) {
				this.quoteSeen = false;
				if (char === '"') {
					this.field += '"';
					continue;
				}
				this.quoted = false;
			}
			if (this.afterCr) {
				this.afterCr = false;
				if (char === "\n") continue;
			}
			if (this.quoted) {
				if (char === '"') this.quoteSeen = true;
				else this.field += char;
			} else if (char === '"') this.quoted = true;
			else if (char === ",") {
				this.row.push(this.field);
				this.field = "";
			} else if (char === "\n") endRow();
			else if (char === "\r") {
				this.afterCr = true;
				endRow();
			} else this.field += char;
		}
		return done;
	}

	/** Call once at the end of the input; returns the last record when the file has no final line break. */
	finish(): string[][] {
		this.row.push(this.field);
		const last = this.row.some((cell) => cell.trim() !== "") ? [this.row] : [];
		this.row = [];
		this.field = "";
		this.quoted = false;
		this.quoteSeen = false;
		return last;
	}
}
