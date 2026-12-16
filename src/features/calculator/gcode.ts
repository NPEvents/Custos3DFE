/**
 * Leitura de ficheiros G-code (texto) para estimar o custo de uma peça.
 *
 * É tolerante aos formatos mais comuns (PrusaSlicer, Bambu Studio, OrcaSlicer, Cura, Simplify3D):
 *  - Cores / filamentos: comentários de configuração do slicer (filament_colour, filament_type,
 *    filament_colour_multiple / filament_colors) e comandos de troca (M600, T0…T15).
 *  - Filamento gasto: comentários de resumo do slicer (filament used [g], total filament weight [g])
 *    ou, em alternativa, o E acumulado por filamento convertido em gramas (diâmetro × densidade),
 *    sem descontar retrações que depois são recuperadas.
 *  - Tempo e tamanho: comentários de resumo (estimated printing time, total estimated time, size) ou,
 *    em alternativa, o tempo estimado do próprio G-code (M73) e a caixa da peça.
 */

export interface GcodeFilament {
  index: number;
  /** Cor em #RRGGBB, quando identificada (comentário do slicer ou código de cor). */
  colorHex: string | null;
  /** Nome/descrição (ex.: PLA, PETG, "Cor 2"). */
  label: string | null;
  /** Gramas gastas deste filamento (null = não identificado). */
  grams: number | null;
  /** Origem das gramas: comentário do slicer ou calculada pelo E acumulado. */
  from?: 'comment' | 'extrusion';
}

export interface GcodeAnalysis {
  fileName: string;
  slicer: 'PrusaSlicer' | 'Bambu Studio' | 'OrcaSlicer' | 'Cura' | 'Simplify3D' | 'Outro';
  /** Cores/filamentos usados na peça, pela ordem dos índices do slicer. */
  filaments: GcodeFilament[];
  /** Total de filamento em gramas (null = não identificado). */
  grams: number | null;
  /** Duração total estimada em minutos (null = não identificada). */
  durationMinutes: number | null;
  /** Medidas da peça em mm (só quando o ficheiro as tem). */
  dimensions: { lengthMm: number; widthMm: number; heightMm: number } | null;
  /** Origem de cada valor, para explicar no ecrã. */
  sources: {
    colors: 'slicer' | 'commands' | 'none';
    grams: 'slicer' | 'extrusion' | 'none';
    duration: 'slicer' | 'm73' | 'none';
  };
  /** Avisos (ex.: valores que o ficheiro não traz). */
  warnings: string[];
}

export class GcodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GcodeError';
  }
}

/** Limites para não tentar ler ficheiros enormes na memória. */
const MAX_BYTES = 512 * 1024 * 1024;
const MAX_LINES = 250_000;

const HEX_RE = /^#?([0-9a-fA-F]{6})/;

function normalizeHex(raw: string): string | null {
  const m = HEX_RE.exec(raw.trim());
  return m ? `#${m[1]!.toUpperCase()}` : null;
}

/** Divide uma lista de cores de um comentário do slicer ("#FF0000,#00FF00" ou "FF0000;00FF00"). */
function splitColors(value: string): string[] {
  return value
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** "12.34" (com ponto ou vírgula decimal) → número. */
function toNumber(s: string | undefined): number | null {
  if (s === undefined) return null;
  const n = Number(s.trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Soma os pares número+unidade de uma só duração: "2h 3m 4s" → 7384. */
function durationToSeconds(t: string): number | null {
  const re = /(\d+(?:[.,]\d+)?)\s*(d|h|min|m|s)\b/gi;
  let totalSeconds = 0;
  let found = false;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    found = true;
    const v = toNumber(m[1]);
    if (v === null) continue;
    const unit = m[2]!.toLowerCase();
    totalSeconds += v * (unit === 'd' ? 86400 : unit === 'h' ? 3600 : unit === 'm' || unit === 'min' ? 60 : 1);
  }
  return found ? totalSeconds : null;
}

/**
 * "1d 2h 3m 4s" / "2h 3min" / "4s" → minutos (arredondado ao minuto).
 *
 * Uma mesma linha pode ter duas durações (ex.: Bambu Studio «model printing time: 5h 56m 36s;
 * total estimated time: 6h 2m 57s»): só se soma uma delas, nunca as duas.
 */
export function parseSlicerDuration(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  // Preferir o tempo total (inclui preparação da máquina) quando existe.
  const total = /(?:total estimated time|total time|estimated printing time)\s*[:=]\s*([^;\n]+)/i.exec(t);
  if (total) {
    const secs = durationToSeconds(total[1]!);
    if (secs !== null) return Math.round(secs / 60);
  }
  const model = /(?:model printing time|print time)\s*[:=]\s*([^;\n]+)/i.exec(t);
  if (model) {
    const secs = durationToSeconds(model[1]!);
    if (secs !== null) return Math.round(secs / 60);
  }
  // Sem etiqueta: só uma duração (não somar duas que estejam separadas por «;»)
  const first = t.split(';')[0]!;
  const secs = durationToSeconds(first);
  return secs === null ? null : Math.round(secs / 60);
}

/** "120x80x45" / "120 x 80 x 45" (mm) → medidas. Só aceita números simples em mm. */
function parseSizeMm(text: string): GcodeAnalysis['dimensions'] {
  const parts = text
    .replace(/\s*(mm|x)\s*/gi, (s) => (s.trim().toLowerCase() === 'x' ? 'x' : ' '))
    .trim()
    .split('x')
    .map((p) => toNumber(p));
  if (parts.length !== 3 || parts.some((p) => p === null || p <= 0)) return null;
  const [l, w, h] = parts as number[];
  return { lengthMm: round1(l!), widthMm: round1(w!), heightMm: round1(h!) };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Código de cor (letra + dígitos, ex.: T0, T1) → índice da ferramenta. */
const parseToolCode = (s: string): number | null => {
  const m = /^(?:T|E)(\d+)$/i.exec(s.trim());
  return m ? Number(m[1]) : null;
};

/** Deteta o slicer pela primeira linha/comentários iniciais. */
function detectSlicer(head: string): GcodeAnalysis['slicer'] {
  const h = head.slice(0, 20000).toLowerCase();
  if (h.includes('bambu studio') || h.includes('bambustudio') || /\bbambu\s*lab\b/.test(h)) return 'Bambu Studio';
  if (h.includes('orcaslicer') || h.includes('orca slicer') || h.includes('orca_slicer')) return 'OrcaSlicer';
  if (h.includes('prusaslicer') || h.includes('superSlicer'.toLowerCase()) || h.includes('prusa slicer')) return 'PrusaSlicer';
  if (h.includes('cura')) return 'Cura';
  if (h.includes('simplify3d')) return 'Simplify3D';
  // Cura sem cabeçalho com o nome: «;FLAVOR:Marlin» + «;TIME:» / «;Filament used:»
  if (/flavor\s*:\s*marlin/i.test(h) && (/;time\s*:/i.test(h) || /filament used\s*:/i.test(h))) return 'Cura';
  return 'Outro';
}

/** Densidade (g/cm³) para converter o E acumulado em gramas. */
const DENSITY: Array<{ re: RegExp; g: number }> = [
  { re: /^(pla|pla\+|plapro|pla pro|matte|pla\s*matte|silky|silk|pla\s*silk)\b/i, g: 1.24 },
  { re: /^(petg|pet)\b/i, g: 1.27 },
  { re: /^(abs|asa)\b/i, g: 1.05 },
  { re: /^tpu\b/i, g: 1.21 },
  { re: /^(pc|polycarbonate)\b/i, g: 1.2 },
  { re: /^nylon|^pa\b/i, g: 1.14 },
];
const densityFor = (label: string | null): number => {
  if (!label) return 1.24;
  for (const d of DENSITY) if (d.re.test(label.trim())) return d.g;
  return 1.24;
};

/**
 * Analisa o texto de um ficheiro G-code. Só lê uma vez o conteúdo e acumula o necessário.
 */
export function analyzeGcode(text: string, fileName = ''): GcodeAnalysis {
  if (/^\s*(<!doctype html|<html)/i.test(text.slice(0, 200))) {
    throw new GcodeError('Este ficheiro parece uma página web, não um G-code. Descarregue o ficheiro .gcode e partilhe esse.');
  }
  if (text.length === 0) throw new GcodeError('O ficheiro está vazio.');

  const head = text.slice(0, 20000);
  const slicer = detectSlicer(head);

  // ---- cor / tipo de filamento declarados no cabeçalho do slicer ----
  const declaredColors: string[] = [];
  const declaredTypes: string[] = [];
  const colourComments: string[] = [];
  let filamentUsedComment: string | null = null;
  let filamentUsedGramsComment: string | null = null;
  let totalWeightComment: string | null = null;
  let totalVolumeComment: string | null = null;
  let filamentDensityComment: string | null = null;
  let durationComment: string | null = null;
  let sizeComment: string | null = null;
  let filamentDiameterComment: string | null = null;
  // Trocas e uso de ferramentas no corpo do ficheiro
  const toolSet = new Set<number>();
  const extrudedByTool = new Map<number, number>(); // índice → mm de E acumulado
  const eByTool = new Map<number, number>(); // E absoluto por ferramenta (modo absoluto)
  const retractByTool = new Map<number, number>(); // retração ainda por recuperar, por ferramenta
  let activeTool = 0;
  // Caixa da peça
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  let sawMove = false;
  // Estado de movimento
  let x = 0, y = 0, z = 0;
  let prevX = 0, prevY = 0, prevZ = 0;
  let nxVal = 0, nyVal = 0, nzVal = 0;
  let relativeE = false;
  let relativeXYZ = false;
  // Tempo (M73)
  let remainingSeconds = 0;
  let totalFromM73 = 0;
  let totalProgress = 0;
  let sawM73 = false;

  const lines = text.split(/\r?\n/);
  const n = Math.min(lines.length, MAX_LINES);

  for (let i = 0; i < n; i++) {
    const raw = lines[i]!;
    // Os comentários do PrusaSlicer/Bambu/Orca usam «;» e os do Cura «;» também; o Simplify3D usa «;»
    // em algumas versões e «(… )» noutras, mas os blocos de configuração seguem sempre «; chave = valor».
    const semi = raw.indexOf(';');
    const code = (semi === -1 ? raw : raw.slice(0, semi)).trim();
    const comment = semi === -1 ? '' : raw.slice(semi + 1).trim();

    // ---- comentários do slicer (cabeçalho e rodapé) ----
    if (comment) {
      // Chave = valor (PrusaSlicer, Bambu Studio, OrcaSlicer) — a chave pode ter [g], (normal mode)…
      const kv = /^([^=]+?)\s*=\s*(.*)$/.exec(comment);
      if (kv) {
        const key = kv[1]!.trim().toLowerCase();
        const val = kv[2]!.trim();
        if (key === 'filament_colour' || key === 'filament_color' || key === 'filament_custom_color') {
          // «#FF0000;#00FF00» (Prusa/Bambu) ou «#FF0000,#00FF00» (Orca); Bambu pode usar «T0;T1»
          const parts = splitColors(val);
          if (parts.length > 0 && !parts.every((p) => parseToolCode(p) !== null)) declaredColors.push(...parts);
        } else if (key === 'filament_type') {
          declaredTypes.push(...val.split(/[,;]/).map((s) => s.trim()).filter(Boolean));
        } else if (key === 'filament_colour_multiple' || key === 'filament_colors') {
          colourComments.push(val);
        } else if (key === 'filament used [g]' || key === 'filament_used_g') {
          filamentUsedGramsComment = val;
        } else if (key === 'filament used' || key === 'filament_used') {
          filamentUsedComment = val;
        } else if (key === 'total filament weight [g]' || key === 'total filament weight') {
          totalWeightComment = val;
        } else if (key === 'estimated printing time (normal mode)' || key === 'estimated printing time') {
          durationComment ??= val;
        } else if (key === 'total estimated time') {
          durationComment ??= val;
        } else if (key === 'size') {
          sizeComment ??= val;
        } else if (key === 'filament_diameter') {
          filamentDiameterComment ??= val;
        }
      }
      // Cura: ;Filament used: 1.23m, 4.56m  /  ;TIME:1234  /  ;Filament weight: 10.5
      const curaFil = /^filament used\s*:\s*(.+)$/i.exec(comment);
      if (curaFil) filamentUsedComment = curaFil[1]!.trim();
      const curaWeight = /^filament weight\s*:\s*(.+)$/i.exec(comment);
      if (curaWeight) filamentUsedGramsComment = curaWeight[1]!.trim();
      const curaTime = /^time\s*:\s*(\d+(?:[.,]\d+)?)\s*$/i.exec(comment);
      if (curaTime) durationComment ??= `${curaTime[1]}s`;
      const curaColor = /^filament_colour\s*:\s*(.+)$/i.exec(comment);
      if (curaColor) declaredColors.push(...splitColors(curaColor[1]!));
      const curaSize = /^(?:size|bbox)\s*:\s*(.+)$/i.exec(comment);
      if (curaSize && sizeComment === null) sizeComment = curaSize[1]!.trim();
      // Bambu/Orca também escrevem «; total estimated time: 1h 2m» e «; total filament weight [g] : 12.3»
      const colonTime = /^(?:total estimated time|model printing time)\s*:\s*(.+)$/i.exec(comment);
      if (colonTime) durationComment ??= colonTime[1]!.trim();
      const colonWeight = /^total filament weight\s*(?:\[g\])?\s*:\s*(.+)$/i.exec(comment);
      if (colonWeight) totalWeightComment = colonWeight[1]!.trim();
      const colonVolume = /^total filament volume\s*\[cm\^?3\]\s*:\s*(.+)$/i.exec(comment);
      if (colonVolume) totalVolumeComment = colonVolume[1]!.trim();
      const colonDensity = /^filament_density\s*:\s*(.+)$/i.exec(comment);
      if (colonDensity) filamentDensityComment = colonDensity[1]!.trim();
      // Sem código G neste segmento, não há mais nada a fazer
      if (!code) continue;
    }

    if (!code) continue;

    // Comandos de código G (primeira palavra = comando); alguns ficheiros usam «T1» ou «G1X10»
    const sp = code.search(/\s/);
    const word = sp === -1 ? code : code.slice(0, sp);
    // Os parâmetros podem vir colados ao comando (ex.: «G1X10Y20E5»)
    const m = /^([GMT]\d+)(.*)$/i.exec(word);
    if (!m) continue;
    const cmd = m[1]!.toUpperCase();
    const rest = (m[2]! + (sp === -1 ? '' : ' ' + code.slice(sp + 1))).trim();

    if (cmd.startsWith('T')) {
      activeTool = Number(cmd.slice(1));
      toolSet.add(activeTool);
      continue;
    }
    if (cmd === 'M600') {
      // Prusa/Bambu/FilamentChange: M600 T1 (ou M600 … T1)
      const t = /\bT(\d+)/.exec(rest);
      if (t) activeTool = Number(t[1]);
      continue;
    }
    if (cmd === 'M73') {
      // M73 P<percent> R<remaining minutes>
      const p = /P(\d+(?:\.\d+)?)/.exec(rest);
      const r = /R(\d+(?:\.\d+)?)/.exec(rest);
      sawM73 = true;
      if (p) totalProgress = Number(p[1]);
      if (r) {
        remainingSeconds = Number(r[1]) * 60;
        const elapsed = progressElapsed(totalProgress, remainingSeconds);
        if (elapsed !== null) totalFromM73 = elapsed + remainingSeconds;      
      }
      continue;
    }
    if (cmd === 'G90') {
      relativeXYZ = false;
      if (/E/.test(rest)) relativeE = false;
      continue;
    }
    if (cmd === 'G91') {
      relativeXYZ = true;
      if (/E/.test(rest)) relativeE = true;
      continue;
    }
    if (cmd === 'M82') {
      relativeE = false;
      continue;
    }
    if (cmd === 'M83') {
      relativeE = true;
      continue;
    }
    if (cmd === 'G92') {
      // G92 E0 / G92 X0 Y0 Z0 E0 — redefine posição
      const e = /\bE(-?\d+(?:\.\d+)?)/i.exec(rest);
      if (e) eByTool.set(activeTool, Number(e[1]));
      if (/\bX/i.test(rest)) x = 0;
      if (/\bY/i.test(rest)) y = 0;
      if (/\bZ/i.test(rest)) z = 0;
      continue;
    }
    if (cmd === 'G0' || cmd === 'G1' || cmd === 'G2' || cmd === 'G3') {
      const eMatch = /\bE(-?\d+(?:\.\d+)?)/i.exec(rest);
      const xMatch = /\bX(-?\d+(?:\.\d+)?)/i.exec(rest);
      const yMatch = /\bY(-?\d+(?:\.\d+)?)/i.exec(rest);
      const zMatch = /\bZ(-?\d+(?:\.\d+)?)/i.exec(rest);
      const toNum = (m: RegExpExecArray | null) => (m ? Number(m[1]) : null);

      if (xMatch || yMatch || zMatch) {
        const nx = toNum(xMatch), ny = toNum(yMatch), nz = toNum(zMatch);
        prevX = x;
        prevY = y;
        prevZ = z;
        nxVal = nx ?? 0;
        nyVal = ny ?? 0;
        nzVal = nz ?? 0;
        x = nx !== null ? (relativeXYZ ? x + nx : nx) : x;
        y = ny !== null ? (relativeXYZ ? y + ny : ny) : y;
        z = nz !== null ? (relativeXYZ ? z + nz : nz) : z;
        if (nx !== null || ny !== null) {
          sawMove = true;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        if (nz !== null) {
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }

      const eVal = toNum(eMatch);
      if (eVal !== null) {
        let delta: number;
        if (relativeE) {
          delta = eVal;
        } else {
          const prev = eByTool.get(activeTool) ?? 0;
          delta = eVal - prev;
          eByTool.set(activeTool, eVal);
        }
        // As retrações não reduzem o consumo: a extrusão seguinte primeiro recupera a retração.
        // Contamos toda a extrusão positiva restante, incluindo purgas/priming sem movimento XY.
        if (delta > 0) {
          const retracted = retractByTool.get(activeTool) ?? 0;
          const recovered = Math.min(delta, retracted);
          retractByTool.set(activeTool, retracted - recovered);
          const deposited = delta - recovered;
          if (deposited > 0) {
            extrudedByTool.set(activeTool, (extrudedByTool.get(activeTool) ?? 0) + deposited);
            if (z > 0.05) toolSet.add(activeTool);
          }
        } else if (delta < 0) {
          retractByTool.set(activeTool, (retractByTool.get(activeTool) ?? 0) - delta);
        }
      }
    }
  }

  // ---- cores / filamentos ----
  const maxTool = Math.max(-1, ...Array.from(toolSet), declaredColors.length - 1);
  const colorsList = declaredColors.length > 0 ? declaredColors : colourComments.length > 0 ? splitColors(colourComments.join(',')) : [];

  // Gramas por filamento, a partir dos comentários do slicer (se existirem)
  const commentGrams: number[] | null = (() => {
    if (filamentUsedGramsComment !== null) {
      const list = filamentUsedGramsComment.split(',').map((s) => toNumber(s.replace(/g$/i, '')));
      if (list.length > 0 && list.some((v) => v !== null)) return list.map((v) => v ?? 0);
    }
    if (totalWeightComment !== null) {
      const list = totalWeightComment.split(',').map((s) => toNumber(s.replace(/g$/i, '')));
      if (list.length > 0 && list.some((v) => v !== null)) return list.map((v) => v ?? 0);
    }
    return null;
  })();

  // O total global pode ser diferente da soma por ferramenta; guardar o valor global para o total.

  let gramsCommentTotal: number | null = null;
  if (totalWeightComment !== null) {
    const weights = totalWeightComment.split(',').map((s) => toNumber(s.replace(/g$/i, '')));
    const validWeights = weights.filter((v): v is number => v !== null);
    if (validWeights.length > 0) {
      const volumes = totalVolumeComment?.split(',').map((value) => toNumber(value)) ?? [];
      const densities = filamentDensityComment?.split(',').map((value) => toNumber(value)) ?? [];
      // Bambu escreve estes volumes em mm³ apesar do rótulo [cm^3]; converter mm³→cm³.
      // A lista de densidades pode incluir bobinas configuradas mas não usadas neste trabalho.
      const hasPreciseVolumeData =
        volumes.length >= validWeights.length &&
        densities.length >= validWeights.length &&
        volumes.slice(0, validWeights.length).every((value) => value !== null) &&
        densities.slice(0, validWeights.length).every((value) => value !== null);
      const preciseVolumeTotal = hasPreciseVolumeData
        ? volumes.slice(0, validWeights.length).reduce<number>((sum, volume, idx) => sum + (volume! / 1000) * densities[idx]!, 0)
        : null;
      gramsCommentTotal = round2(preciseVolumeTotal !== null ? preciseVolumeTotal : validWeights.reduce((sum, value) => sum + value, 0));
    }
  }
  if (gramsCommentTotal === null && filamentUsedGramsComment !== null) {
    const values = filamentUsedGramsComment.split(',').map((s) => toNumber(s.replace(/g$/i, '')));
    const validValues = values.filter((v): v is number => v !== null);
    if (validValues.length > 0) gramsCommentTotal = round2(validValues.reduce((sum, value) => sum + round2(value), 0));
  }

  // Cura/Simplify3D dão o comprimento em metros ("1.23m, 4.56m") — converter com o diâmetro (1,75 mm)
  const commentLengthsM: number[] | null = (() => {
    if (filamentUsedComment === null) return null;
    const parts = filamentUsedComment.split(',').map((s) => s.trim());
    if (parts.length === 0) return null;
    const values = parts.map((p) => {
      const m = /^([\d.,]+)\s*(m|g)?$/i.exec(p);
      const v = toNumber(m?.[1]);
      return v === null ? null : { v, unit: (m?.[2] ?? 'm').toLowerCase() };
    });
    if (values.some((v) => v === null)) return null;
    return values.map((v) => (v!.unit === 'm' ? v!.v : null)) as number[];
  })();
  const diameterMm = (() => {
    const v = toNumber((filamentDiameterComment ?? '1.75').split(',')[0]);
    return v && v > 0 ? v : 1.75;
  })();

  const commentGramsFromLength: number[] | null =
    commentLengthsM && commentLengthsM.every((v) => v !== null)
      ? commentLengthsM.map((meters, idx) => {
        const type = declaredTypes[idx] ?? declaredTypes[0] ?? null;
        const density = densityFor(type);
        const area = Math.PI * (diameterMm / 2) ** 2; // mm²
        return round2(meters! * 1000 * area * 1e-3 * density); // mm→cm³ × g/cm³
      })
      : null;

  const gramsFromComments = commentGrams ?? commentGramsFromLength;
  // Densidade por índice para o E acumulado (usa o tipo declarado; se não houver, PLA)
  const densityByIndex = (idx: number) => densityFor(declaredTypes[idx] ?? declaredTypes[0] ?? null);
  const area = Math.PI * (diameterMm / 2) ** 2;
  const extrusionGrams = (idx: number) => {
    const mm = extrudedByTool.get(idx);
    if (mm === undefined || mm <= 0) return null;
    return round2((mm * area / 1000) * densityByIndex(idx)); // mm³ → cm³ × g/cm³
  };

  // Índices usados: os que têm gramas > 0 deste ficheiro; se nada disso, as ferramentas encontradas
  const usedIndicesRaw: number[] = [];
  if (gramsFromComments) {
    gramsFromComments.forEach((g, idx) => {
      if ((g ?? 0) > 0) usedIndicesRaw.push(idx);
    });
  }
  if (usedIndicesRaw.length === 0) {
    for (const idx of toolSet) if ((extrudedByTool.get(idx) ?? 0) > 0) usedIndicesRaw.push(idx);
  }
  if (usedIndicesRaw.length === 0 && maxTool >= 0) usedIndicesRaw.push(0);
  if (usedIndicesRaw.length === 0) usedIndicesRaw.push(0);
  const usedIndices = Array.from(new Set(usedIndicesRaw)).sort((a, b) => a - b);

  const filaments: GcodeFilament[] = usedIndices.map((idx) => {
    const declared = colorsList[idx];
    const colorHex = declared ? normalizeHex(declared) : null;
    const type = declaredTypes[idx]?.trim() || null;
    let grams: number | null = null;
    let from: GcodeFilament['from'];
    if (gramsFromComments && gramsFromComments[idx] !== undefined && gramsFromComments[idx] !== null) {
      grams = round2(gramsFromComments[idx]!);
      from = 'comment';
    } else if (extrusionGrams(idx) !== null) {
      grams = extrusionGrams(idx);
      from = 'extrusion';
    }
    return {
      index: idx,
      colorHex,
      label: type,
      grams,
      from,
    };
  });

  // Se o ficheiro tem comentário com uma única cor/tipo e só um filamento usado, aproveita-o
  if (filaments.length === 1) {
    const f = filaments[0]!;
    if (!f.colorHex) f.colorHex = colorHexSingle(declaredColors, colorsList);
    if (!f.label && declaredTypes[0]) f.label = declaredTypes[0]!.trim() || null;
  }

  // Total de gramas: o resumo global do slicer prevalece sobre a soma por cor,
  // porque é o valor total consumido e pode incluir filamento não separado por ferramenta.
  let grams: number | null = null;
  const gramsSource: GcodeAnalysis['sources']['grams'] =
    gramsCommentTotal !== null || filaments.some((f) => f.from === 'comment')
      ? 'slicer'
      : filaments.some((f) => f.from === 'extrusion')
        ? 'extrusion'
        : 'none';
  const allHaveGrams = filaments.every((f) => f.grams !== null);
  if (gramsCommentTotal !== null) grams = round2(gramsCommentTotal);
  else if (allHaveGrams) grams = round2(filaments.reduce((s, f) => s + (f.grams ?? 0), 0));

  // ---- duração ----
  let durationMinutes: number | null = null;
  let durationSource: GcodeAnalysis['sources']['duration'] = 'none';
  if (durationComment) {
    durationMinutes = parseSlicerDuration(durationComment);
    if (durationMinutes !== null) durationSource = 'slicer';
  }
  if (durationMinutes === null && sawM73 && totalFromM73 > 0) {
    durationMinutes = Math.round(totalFromM73 / 60);
    durationSource = 'm73';
  }

  // ---- dimensões ----
  let dimensions: GcodeAnalysis['dimensions'] = null;
  if (sizeComment) dimensions = parseSizeMm(sizeComment);
  if (!dimensions && sawMove && maxX - minX > 0 && maxY - minY > 0) {
    dimensions = {
      lengthMm: round1(maxX - minX),
      widthMm: round1(maxY - minY),
      heightMm: round1(Math.max(0, maxZ - minZ)),
    };
  }

  // ---- avisos / origem ----
  const warnings: string[] = [];
  if (durationMinutes === null) warnings.push('O ficheiro não traz o tempo de impressão. Indique-o à mão.');
  if (grams === null) warnings.push('O ficheiro não traz o filamento gasto. Indique o peso à mão.');
  const hasColors = filaments.some((f) => f.colorHex !== null);
  if (!hasColors) warnings.push('Não foram encontradas cores no ficheiro. Pode escolher uma cor por filamento.');

  return {
    fileName,
    slicer,
    filaments,
    grams,
    durationMinutes,
    dimensions,
    sources: {
      colors: hasColors ? (declaredColors.length > 0 || colourComments.length > 0 ? 'slicer' : 'commands') : 'none',
      grams: gramsSource,
      duration: durationSource,
    },
    warnings,
  };
}

/** Cor quando o ficheiro só declara uma (filament_colour = #RRGGBB). */
function colorHexSingle(declaredColors: string[], colorsList: string[]): string | null {
  const first = declaredColors[0] ?? colorsList[0];
  return first ? normalizeHex(first) : null;
}

/** Calcula o tempo decorrido a partir de M73 P (percentagem) e R (restantes minutos). */
function progressElapsed(percent: number, remainingSeconds: number): number | null {
  if (percent <= 0 || percent >= 100) return null;
  // restantes = total × (1 − p) → total = restantes / (1 − p)
  const total = remainingSeconds / (1 - percent / 100);
  if (!Number.isFinite(total) || total <= 0) return null;
  return total - remainingSeconds;
}

/** Lê um File do browser e devolve a análise. */
export async function analyzeGcodeFile(file: File): Promise<GcodeAnalysis> {
  if (file.size > MAX_BYTES) {
    throw new GcodeError(`O ficheiro tem ${(file.size / 1024 / 1024).toFixed(0)} MB. O máximo suportado é ${MAX_BYTES / 1024 / 1024} MB.`);
  }
  const text = await file.text();
  return analyzeGcode(text, file.name);
}

/** Nome legível de uma cor: usa o tipo (PLA, PETG…) e a cor quando há. */
export function filamentLabel(f: GcodeFilament): string {
  const parts: string[] = [];
  if (f.label) parts.push(f.label);
  parts.push(f.colorHex ? `#${f.colorHex.slice(1)}` : `Cor ${f.index + 1}`);
  return parts.join(' · ');
}

/** Número de linhas lidas (para testes/limites). */
export const GCODE_MAX_LINES = MAX_LINES;
