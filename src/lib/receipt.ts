import type { Unit } from "../types";
import { IngredientIndex, defaultIndex } from "./ingredients";
import { parseUnit } from "./units";

export interface ReceiptItem {
  raw: string;
  name: string;
  qty: number | null;
  unit: Unit;
  ref?: string;
}

const SKIP = /\b(totale|subtotale|sub\s?totale|iva|resto|contant[ei]|carta|bancomat|pagamento|pagato|sconto|arrotond|importo|scontrino|documento|cassa|cassiere|operatore|negozio|punti|saldo|fidelity|card|p\.?\s?iva|tel\.?|via|viale|piazza|grazie|arrivederci|reparto|rt\b|n\.\s?\d|ora\b|data\b|descrizione|prezzo|euro|eur|codice)\b/i;
const PRICE_TAIL = /\s+[-+]?\d{1,4}[.,]\d{2}\s*(?:€|eur)?\s*[A-Z]?\s*$/;

/** Estrae quantità/unità dal nome di un prodotto ("PASTA 500G", "LATTE UHT 1L", "UOVA 6PZ", "6X125G"). */
function packSize(s: string): { qty: number | null; unit: Unit; rest: string } {
  let m = s.match(/(\d+)\s*[xX]\s*(\d+(?:[.,]\d+)?)\s*(kg|g|gr|ml|cl|l|lt)\b/i);
  if (m) {
    const u = parseUnit(m[3])!;
    return { qty: +m[1] * parseFloat(m[2].replace(",", ".")) * u.mult, unit: u.unit, rest: s.replace(m[0], " ") };
  }
  m = s.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|gr|ml|cl|dl|l|lt|hg)\b/i);
  if (m) {
    const u = parseUnit(m[2])!;
    return { qty: parseFloat(m[1].replace(",", ".")) * u.mult, unit: u.unit, rest: s.replace(m[0], " ") };
  }
  m = s.match(/(\d+)\s*(pz|pezzi|pz\.)\b/i);
  if (m) return { qty: +m[1], unit: "pz", rest: s.replace(m[0], " ") };
  return { qty: null, unit: "pz", rest: s };
}

/** Testo OCR di uno scontrino → prodotti riconosciuti (da confermare a mano nell'app). */
export function parseReceiptText(text: string, index: IngredientIndex = defaultIndex): ReceiptItem[] {
  const out: ReceiptItem[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.replace(/\s+/g, " ").trim();
    if (line.length < 3) continue;
    if (SKIP.test(line)) continue;
    if (/^[\d\s.,:/\-€*#]+$/.test(line)) continue;
    // quantità iniziale "2 x LATTE" / "2 LATTE"
    let mult = 1;
    const lead = line.match(/^(\d{1,2})\s*[xX*]\s+/);
    if (lead) { mult = +lead[1]; line = line.slice(lead[0].length); }
    line = line.replace(PRICE_TAIL, "").replace(/\s+\d{1,3}[.,]\d{3}\s*$/, "").trim(); // prezzo e peso al kg
    line = line.replace(/[€*#]+/g, " ").trim();
    if (line.length < 3 || /^\d/.test(line) && !/[a-z]/i.test(line)) continue;
    const pack = packSize(line);
    const name = pack.rest.replace(/[^\p{L}\s'’]/gu, " ").replace(/\s+/g, " ").trim().toLowerCase();
    if (name.length < 3) continue;
    const info = index.find(name);
    let qty = pack.qty === null ? null : pack.qty * mult;
    let unit = pack.unit;
    if (qty === null) {
      if (info?.stockUnit === "pz") { qty = mult; unit = "pz"; }
      else if (info) { qty = null; unit = info.stockUnit ?? "g"; }
    }
    out.push({ raw: rawLine.trim(), name: info?.name.toLowerCase() ?? name, qty, unit, ref: info?.id });
  }
  return out;
}
