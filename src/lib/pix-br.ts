import { supabase } from "@/integrations/supabase/client";

export const PIX_KEY = "9a4409c4-3183-4e1d-afa1-7542285221a9";
export const MERCHANT_NAME = "DEAD PRESIDENTS";
export const MERCHANT_CITY = "SAO PAULO";
export const CART_STORAGE_KEY = "dp_pix_cart_v1";
export const ADDRESS_STORAGE_KEY = "dp_shipping_v1";
export const ORDERS_STORAGE_KEY = "dp_orders_v1";

export const UF_LIST = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export interface CartItem {
  id: string;
  name: string;
  image: string;
  unitPrice: number;
  shipExtra: number;
  shipLabel: string;
  qty: number;
}

export interface ShippingAddress {
  nome: string;
  cpf: string;
  contato: string;
  cep: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export interface SavedOrder {
  id: string;
  createdAt: string;
  total: number;
  status: string;
  items: CartItem[];
  address: ShippingAddress;
  emv: string;
}

export const EMPTY_ADDRESS: ShippingAddress = {
  nome: "",
  cpf: "",
  contato: "",
  cep: "",
  rua: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
};

/* -------------------------------------------------------------------------- */
/*  Formatting & Local Storage                                                */
/* -------------------------------------------------------------------------- */
export function formatBRL(value: number): string {
  const num = Number(value) || 0;
  return "R$ " + num.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function maskCep(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function maskCpf(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function loadCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalAddress(): ShippingAddress {
  if (typeof window === "undefined") return { ...EMPTY_ADDRESS };
  try {
    const raw = window.localStorage.getItem(ADDRESS_STORAGE_KEY);
    return raw ? { ...EMPTY_ADDRESS, ...JSON.parse(raw) } : { ...EMPTY_ADDRESS };
  } catch {
    return { ...EMPTY_ADDRESS };
  }
}

export function saveLocalAddress(addr: ShippingAddress): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(addr));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalOrders(): SavedOrder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalOrders(orders: SavedOrder[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders.slice(0, 25)));
  } catch {
    // ignore storage errors
  }
}

export async function lookupCep(
  cep: string,
): Promise<{ rua?: string; bairro?: string; cidade?: string; uf?: string } | null> {
  const digits = cep.replace(/\D/g, "");
  if (digits.length !== 8) return null;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      erro?: boolean;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    };
    if (data.erro) return null;
    return {
      rua: data.logradouro || undefined,
      bairro: data.bairro || undefined,
      cidade: data.localidade || undefined,
      uf: data.uf || undefined,
    };
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/*  Supabase Profile Sync (Address + Orders in user_metadata)                 */
/* -------------------------------------------------------------------------- */
export async function saveAddressToProfile(addr: ShippingAddress): Promise<void> {
  saveLocalAddress(addr);
  try {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      await supabase.auth.updateUser({
        data: {
          full_name: addr.nome || data.user.user_metadata?.["full_name"],
          shipping_address: addr,
        },
      });
    }
  } catch {
    // Offline/local fallback already saved
  }
}

export async function saveOrderToProfile(order: SavedOrder): Promise<SavedOrder[]> {
  const local = loadLocalOrders();
  const merged = [order, ...local.filter((o) => o.id !== order.id)].slice(0, 25);
  saveLocalOrders(merged);
  try {
    const { data } = await supabase.auth.getUser();
    if (data.user) {
      const existing = Array.isArray(data.user.user_metadata?.["orders"])
        ? (data.user.user_metadata["orders"] as SavedOrder[])
        : [];
      const combined = [order, ...existing.filter((o) => o.id !== order.id)].slice(0, 25);
      await supabase.auth.updateUser({
        data: { orders: combined },
      });
      return combined;
    }
  } catch {
    // Offline/local fallback already saved
  }
  return merged;
}

/* -------------------------------------------------------------------------- */
/*  BR Code / EMVCo PIX Payload + CRC16-CCITT (0x1021, init 0xFFFF)           */
/* -------------------------------------------------------------------------- */
function tlv(id: string, value: string): string {
  const len = value.length < 10 ? `0${value.length}` : String(value.length);
  return `${id}${len}${value}`;
}

export function crc16ccitt(str: string): string {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function buildPixEmv(amount: number): string {
  const merchantAccount = tlv("26", tlv("00", "br.gov.bcb.pix") + tlv("01", PIX_KEY));
  let payload = tlv("00", "01") + merchantAccount + tlv("52", "0000") + tlv("53", "986");
  const num = Number(amount);
  if (Number.isFinite(num) && num > 0) {
    payload += tlv("54", num.toFixed(2));
  }
  payload +=
    tlv("58", "BR") +
    tlv("59", MERCHANT_NAME) +
    tlv("60", MERCHANT_CITY) +
    tlv("62", tlv("05", "***")) +
    "6304";
  return payload + crc16ccitt(payload);
}

/* -------------------------------------------------------------------------- */
/*  ISO/IEC 18004 QR Code Encoder (Byte Mode, ECC Level L, Versions 1-12)     */
/* -------------------------------------------------------------------------- */
const VERSIONS_L: Array<readonly [number, number, number, number, number, number] | null> = [
  null,
  [26, 7, 1, 19, 0, 0],
  [44, 10, 1, 34, 0, 0],
  [70, 15, 1, 55, 0, 0],
  [100, 20, 1, 80, 0, 0],
  [134, 26, 1, 108, 0, 0],
  [172, 18, 2, 68, 0, 0],
  [196, 20, 2, 78, 0, 0],
  [242, 24, 2, 97, 0, 0],
  [292, 30, 2, 116, 0, 0],
  [346, 18, 2, 68, 2, 69],
  [404, 20, 4, 81, 0, 0],
  [466, 24, 2, 92, 2, 93],
];

const ALIGN_POS: Array<readonly number[] | null> = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
];

const GF_EXP = new Array<number>(512);
const GF_LOG = new Array<number>(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let j = 255; j < 512; j++) GF_EXP[j] = GF_EXP[j - 255]!;
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGenPoly(deg: number): number[] {
  let poly = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]!;
      next[j + 1] ^= gfMul(poly[j]!, GF_EXP[i]!);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: number[], ecLen: number): number[] {
  const gen = rsGenPoly(ecLen);
  const msg = [...data, ...new Array<number>(ecLen).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const coef = msg[i]!;
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] ^= gfMul(gen[j]!, coef);
      }
    }
  }
  return msg.slice(data.length);
}

function toUtf8Bytes(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x80) bytes.push(c);
    else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return bytes;
}

function chooseVersion(byteLen: number): number {
  for (let v = 1; v < VERSIONS_L.length; v++) {
    const spec = VERSIONS_L[v]!;
    const dataCap = spec[2] * spec[3] + spec[4] * spec[5];
    const headerBits = 4 + (v < 10 ? 8 : 16);
    if (headerBits + byteLen * 8 <= dataCap * 8) return v;
  }
  return 12;
}

function buildCodewords(bytes: number[], version: number): number[] {
  const spec = VERSIONS_L[version]!;
  const [, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = spec;
  const totalData = g1Blocks * g1Data + g2Blocks * g2Data;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(4, 4);
  pushBits(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = totalData * 8;
  const term = Math.min(4, maxBits - bits.length);
  for (let t = 0; t < term; t++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCW: number[] = [];
  for (let b = 0; b < bits.length; b += 8) {
    let val = 0;
    for (let k = 0; k < 8; k++) val = (val << 1) | bits[b + k]!;
    dataCW.push(val);
  }
  const padBytes = [0xec, 0x11];
  let pIdx = 0;
  while (dataCW.length < totalData) {
    dataCW.push(padBytes[pIdx % 2]!);
    pIdx++;
  }

  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (let b1 = 0; b1 < g1Blocks; b1++) {
    const blk = dataCW.slice(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, ecPerBlock));
  }
  for (let b2 = 0; b2 < g2Blocks; b2++) {
    const blk = dataCW.slice(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, ecPerBlock));
  }

  const result: number[] = [];
  const maxDataLen = Math.max(g1Data, g2Data);
  for (let c = 0; c < maxDataLen; c++) {
    for (const blk of dataBlocks) if (c < blk.length) result.push(blk[c]!);
  }
  for (let e = 0; e < ecPerBlock; e++) {
    for (const blk of ecBlocks) result.push(blk[e]!);
  }
  return result;
}

function formatBits(mask: number): number {
  const data = (1 << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function versionBits(version: number): number {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem;
}

export function encodeQr(text: string): { size: number; modules: number[][] } {
  const bytes = toUtf8Bytes(text);
  const version = chooseVersion(bytes.length);
  const size = version * 4 + 17;
  const codewords = buildCodewords(bytes, version);

  const mat: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(-1));
  const isFunc: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  const setFunc = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      mat[r]![c] = val ? 1 : 0;
      isFunc[r]![c] = true;
    }
  };

  const drawFinder = (tr: number, tc: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const rr = tr + dr;
        const cc = tc + dc;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const center = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(rr, cc, inside && (border || center));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  const aligns = ALIGN_POS[version]!;
  for (const ar of aligns) {
    for (const ac of aligns) {
      if (isFunc[ar]![ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFunc(ar + dr, ac + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6]![i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i]![6]) setFunc(i, 6, i % 2 === 0);
  }
  setFunc(size - 8, 8, true);

  for (let f = 0; f < 9; f++) {
    if (!isFunc[8]![f]) setFunc(8, f, false);
    if (!isFunc[f]![8]) setFunc(f, 8, false);
  }
  for (let f2 = 0; f2 < 8; f2++) {
    if (!isFunc[8]![size - 1 - f2]) setFunc(8, size - 1 - f2, false);
    if (!isFunc[size - 1 - f2]![8]) setFunc(size - 1 - f2, 8, false);
  }

  if (version >= 7) {
    const vBits = versionBits(version);
    for (let vi = 0; vi < 18; vi++) {
      const bit = Boolean((vBits >> vi) & 1);
      const vr = Math.floor(vi / 3);
      const vc = size - 11 + (vi % 3);
      setFunc(vr, vc, bit);
      setFunc(vc, vr, bit);
    }
  }

  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col = 5;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const cc = col - dx;
        if (!isFunc[row]![cc]) {
          let bitVal = 0;
          if (bitIdx < totalBits) {
            bitVal = (codewords[bitIdx >> 3]! >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          mat[row]![cc] = bitVal;
        }
      }
    }
    upward = !upward;
  }

  let bestScore = Infinity;
  let bestMat = mat;
  for (let mask = 0; mask < 8; mask++) {
    const copy = mat.map((rowArr) => rowArr.slice());
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (isFunc[r]![c]) continue;
        let flip = false;
        if (mask === 0) flip = (r + c) % 2 === 0;
        else if (mask === 1) flip = r % 2 === 0;
        else if (mask === 2) flip = c % 3 === 0;
        else if (mask === 3) flip = (r + c) % 3 === 0;
        else if (mask === 4) flip = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        else if (mask === 5) flip = ((r * c) % 2) + ((r * c) % 3) === 0;
        else if (mask === 6) flip = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        else if (mask === 7) flip = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
        if (flip) copy[r]![c] ^= 1;
      }
    }
    const fb = formatBits(mask);
    for (let k = 0; k < 6; k++) copy[8]![k] = (fb >> (14 - k)) & 1;
    copy[8]![7] = (fb >> 8) & 1;
    copy[8]![8] = (fb >> 7) & 1;
    copy[7]![8] = (fb >> 6) & 1;
    for (let k2 = 0; k2 < 6; k2++) copy[5 - k2]![8] = (fb >> (5 - k2)) & 1;
    for (let k3 = 0; k3 < 8; k3++) copy[8]![size - 1 - k3] = (fb >> k3) & 1;
    for (let k4 = 0; k4 < 7; k4++) copy[size - 1 - k4]![8] = (fb >> (14 - k4)) & 1;

    let score = 0;
    let dark = 0;
    for (let pr = 0; pr < size; pr++) {
      let runR = 1;
      let runC = 1;
      for (let pc = 0; pc < size; pc++) {
        if (copy[pr]![pc]) dark++;
        if (pc > 0) {
          if (copy[pr]![pc] === copy[pr]![pc - 1]) {
            runR++;
            if (runR === 5) score += 3;
            else if (runR > 5) score += 1;
          } else runR = 1;
          if (copy[pc]![pr] === copy[pc - 1]![pr]) {
            runC++;
            if (runC === 5) score += 3;
            else if (runC > 5) score += 1;
          } else runC = 1;
        }
      }
    }
    score += Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
    if (score < bestScore) {
      bestScore = score;
      bestMat = copy;
    }
  }
  return { size, modules: bestMat };
}

export function renderQrToCanvas(canvas: HTMLCanvasElement, text: string, pxSize = 232): void {
  const qr = encodeQr(text);
  const quiet = 4;
  const total = qr.size + quiet * 2;
  const scale = Math.max(2, Math.floor(pxSize / total));
  const dim = total * scale;
  canvas.width = dim;
  canvas.height = dim;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, dim, dim);
  ctx.fillStyle = "#0f172a";
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r]![c]) {
        ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }
}
