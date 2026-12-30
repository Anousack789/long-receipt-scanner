import type { RgbaFrame } from "long-receipt-scanner";

export interface SyntheticReceiptConfig {
  itemCount: number;
  width: number;
  frameHeight: number;
  overlapRatio: number;
  simulateJitter: boolean;
  jitterPx: number;
  includeDuplicateFrame: boolean;
}

export interface SyntheticReceiptBundle {
  frames: RgbaFrame[];
  groundTruthDataUrl: string;
  groundTruthWidth: number;
  groundTruthHeight: number;
  totalItems: number;
  totalAmount: number;
  maxAbsDx: number;
}

const CATALOG: ReadonlyArray<{ name: string; sku: string; price: number; unit?: string }> = [
  { name: "ORGANIC WHOLE MILK 1L", sku: "885012", price: 4.49 },
  { name: "SOURDOUGH BOULE LOAF", sku: "440198", price: 5.95 },
  { name: "FREE-RANGE EGGS (12CT)", sku: "291044", price: 6.29 },
  { name: "ESPRESSO BEANS 250G", sku: "772310", price: 11.5 },
  { name: "HONEYCRISP APPLES", sku: "328301", price: 3.84, unit: "1.2lb" },
  { name: "GREEK YOGURT PLAIN", sku: "619023", price: 4.79 },
  { name: "EXTRA VIRGIN OLIVE OIL", sku: "503211", price: 14.99 },
  { name: "FRESH AVOCADO HASS", sku: "404600", price: 1.99 },
  { name: "ARTISAN CHEDDAR 200G", sku: "882144", price: 6.49 },
  { name: "SPARKLING WATER 6PK", sku: "102938", price: 7.25 },
  { name: "BABY SPINACH CLAMSHELL", sku: "300412", price: 3.99 },
  { name: "CHERRY TOMATOES VINE", sku: "466401", price: 4.29 },
  { name: "DARK CHOCOLATE 72%", sku: "991204", price: 4.5 },
  { name: "COLD BREW CONCENTRATE", sku: "718290", price: 8.99 },
  { name: "ALMOND BUTTER ROASTED", sku: "554321", price: 9.49 },
  { name: "OAT BARISTA BLEND", sku: "667123", price: 4.99 },
  { name: "PASTA RIGATONI 500G", sku: "212345", price: 2.89 },
  { name: "SAN MARZANO TOMATOES", sku: "212990", price: 4.19 },
  { name: "ROASTED GARLIC HUMMUS", sku: "334455", price: 3.79 },
  { name: "SEA SALT CRACKERS", sku: "445566", price: 3.49 },
  { name: "SALMON FILLET ATLANTIC", sku: "778899", price: 13.75 },
  { name: "JASMINE RICE 1KG", sku: "112233", price: 5.25 },
  { name: "BANANAS ORGANIC", sku: "940110", price: 1.42, unit: "1.6lb" },
  { name: "BLUEBERRIES 18OZ", sku: "424001", price: 5.99 },
  { name: "GREEN TEA MATCHA TIN", sku: "808707", price: 16.0 },
  { name: "LEMONS MEYER (4CT)", sku: "405302", price: 3.19 },
  { name: "KITCHEN PAPER TOWELS", sku: "601209", price: 6.99 },
  { name: "PARMESAN REGGIANO", sku: "884422", price: 8.75 },
];

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function drawReceiptCanvas(width: number, itemCount: number) {
  const lineHeight = 36;
  const headerHeight = 290;
  const summaryHeight = 260;
  const barcodeHeight = 165;
  const footerHeight = 120;
  const topBottomPad = 48;

  const height =
    topBottomPad * 2 +
    headerHeight +
    itemCount * lineHeight +
    summaryHeight +
    barcodeHeight +
    footerHeight;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas context for synthetic receipt.");
  }

  const rand = seededRandom(20261230 + itemCount * 97);

  // Warm thermal paper base with slight vertical lighting variation
  const paperGrad = ctx.createLinearGradient(0, 0, width, height);
  paperGrad.addColorStop(0, "#fdfcf8");
  paperGrad.addColorStop(0.5, "#f9f7f1");
  paperGrad.addColorStop(1, "#f6f3eb");
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle side shadow edges to resemble a real receipt resting on a desk
  const leftEdge = ctx.createLinearGradient(0, 0, 26, 0);
  leftEdge.addColorStop(0, "rgba(15, 23, 42, 0.08)");
  leftEdge.addColorStop(1, "rgba(15, 23, 42, 0)");
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, 26, height);

  const rightEdge = ctx.createLinearGradient(width - 26, 0, width, 0);
  rightEdge.addColorStop(0, "rgba(15, 23, 42, 0)");
  rightEdge.addColorStop(1, "rgba(15, 23, 42, 0.08)");
  ctx.fillStyle = rightEdge;
  ctx.fillRect(width - 26, 0, 26, height);

  // Very light horizontal thermal grain for realism & feature richness
  ctx.fillStyle = "rgba(15, 23, 42, 0.018)";
  for (let y = 0; y < height; y += 4) {
    const bandW = width * (0.25 + rand() * 0.55);
    const bandX = rand() * (width - bandW);
    ctx.fillRect(bandX, y, bandW, 1);
  }

  const padX = Math.round(width * 0.07);
  const innerW = width - padX * 2;
  const mono = (size: number, weight = "500") =>
    `${weight} ${Math.round(size * (width / 800))}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

  const drawDashedRule = (y: number, label?: string) => {
    ctx.save();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();
    ctx.restore();
    if (label) {
      ctx.fillStyle = "#f9f7f1";
      const metrics = ctx.measureText(label);
      ctx.fillRect(width / 2 - metrics.width / 2 - 12, y - 10, metrics.width + 24, 20);
      ctx.fillStyle = "#1e293b";
      ctx.textAlign = "center";
      ctx.fillText(label, width / 2, y + 6);
    }
  };

  let y = topBottomPad + 42;
  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";

  // Store emblem box
  const boxW = Math.round(innerW * 0.62);
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 3;
  ctx.strokeRect(width / 2 - boxW / 2, y - 34, boxW, 62);
  ctx.font = mono(34, "700");
  ctx.fillText("NORTHSIDE MARKET", width / 2, y + 10);

  y += 56;
  ctx.font = mono(20, "500");
  ctx.fillStyle = "#1e293b";
  ctx.fillText("482 CEDAR AVENUE, SUITE 104", width / 2, y);
  y += 28;
  ctx.fillText("PORTLAND, OR 97209  •  (503) 555-0148", width / 2, y);
  y += 28;
  ctx.fillText("WWW.NORTHSIDEMARKET.EXAMPLE", width / 2, y);

  y += 38;
  drawDashedRule(y);
  y += 32;

  ctx.textAlign = "left";
  ctx.font = mono(19, "600");
  ctx.fillText("ORDER: #NM-408291", padX, y);
  ctx.textAlign = "right";
  ctx.fillText("REG: 04  CASHIER: MAYA", width - padX, y);
  y += 28;
  ctx.textAlign = "left";
  ctx.fillText("DATE:  2026-12-30  16:42:18", padX, y);
  ctx.textAlign = "right";
  ctx.fillText(`ITEMS: ${itemCount}`, width - padX, y);

  y += 28;
  drawDashedRule(y);
  y += 34;

  // Column header
  ctx.font = mono(18, "700");
  ctx.fillStyle = "#0f172a";
  ctx.textAlign = "left";
  ctx.fillText("QTY  DESCRIPTION", padX, y);
  ctx.textAlign = "right";
  ctx.fillText("AMOUNT", width - padX, y);
  y += 14;
  ctx.fillRect(padX, y, innerW, 2);
  y += 30;

  let subtotal = 0;

  for (let i = 0; i < itemCount; i++) {
    const item = CATALOG[Math.floor(rand() * CATALOG.length)];
    const qty = rand() > 0.78 ? 2 : 1;
    const lineTotal = Number((item.price * qty).toFixed(2));
    subtotal += lineTotal;

    // Subtle alternating shading every 4 rows for easy visual stitch-seam inspection
    if (i % 4 === 0) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.035)";
      ctx.fillRect(padX - 6, y - 22, innerW + 12, lineHeight - 2);
    }

    const rowNum = String(i + 1).padStart(2, "0");
    ctx.fillStyle = "#0f172a";
    ctx.font = mono(19, "600");
    ctx.textAlign = "left";
    ctx.fillText(`${qty}x  ${item.name}`, padX, y);

    ctx.textAlign = "right";
    ctx.fillText(`$${lineTotal.toFixed(2)}`, width - padX, y);

    // Secondary micro-line with SKU & row number for strong vertical alignment anchors
    ctx.fillStyle = "#475569";
    ctx.font = mono(13, "500");
    ctx.textAlign = "left";
    const meta = `    #${rowNum}  SKU:${item.sku}${item.unit ? `  (${item.unit})` : ""}`;
    ctx.fillText(meta, padX, y + 14);

    y += lineHeight;

    // Section divider every 16 items
    if ((i + 1) % 16 === 0 && i < itemCount - 4) {
      ctx.fillStyle = "#64748b";
      ctx.font = mono(14, "600");
      drawDashedRule(y - 8, `SECTION ${Math.floor((i + 1) / 16) + 1}`);
    }
  }

  y += 18;
  drawDashedRule(y);
  y += 38;

  const tax = Number((subtotal * 0.085).toFixed(2));
  const total = Number((subtotal + tax).toFixed(2));

  ctx.fillStyle = "#0f172a";
  ctx.font = mono(21, "500");
  ctx.textAlign = "left";
  ctx.fillText("SUBTOTAL", padX, y);
  ctx.textAlign = "right";
  ctx.fillText(`$${subtotal.toFixed(2)}`, width - padX, y);

  y += 32;
  ctx.textAlign = "left";
  ctx.fillText("EST. TAX (8.5%)", padX, y);
  ctx.textAlign = "right";
  ctx.fillText(`$${tax.toFixed(2)}`, width - padX, y);

  y += 16;
  ctx.fillRect(padX, y, innerW, 3);
  y += 42;

  ctx.font = mono(30, "700");
  ctx.textAlign = "left";
  ctx.fillText("TOTAL DUE", padX, y);
  ctx.textAlign = "right";
  ctx.fillText(`$${total.toFixed(2)}`, width - padX, y);

  y += 42;
  ctx.font = mono(19, "500");
  ctx.fillStyle = "#1e293b";
  ctx.textAlign = "left";
  ctx.fillText("VISA CONTACTLESS  •••• 4242", padX, y);
  ctx.textAlign = "right";
  ctx.fillText(`$${total.toFixed(2)}`, width - padX, y);
  y += 28;
  ctx.textAlign = "left";
  ctx.fillText("AUTH CODE: 08472C", padX, y);
  ctx.textAlign = "right";
  ctx.fillText("APPROVED", width - padX, y);

  y += 36;
  drawDashedRule(y);
  y += 34;

  // Barcode block
  const barcodeW = Math.round(innerW * 0.78);
  const barcodeX = Math.round(width / 2 - barcodeW / 2);
  const barH = 92;
  let bx = barcodeX;
  ctx.fillStyle = "#0f172a";
  while (bx < barcodeX + barcodeW - 6) {
    const barW = rand() > 0.65 ? 5 : rand() > 0.35 ? 3 : 2;
    const gapW = rand() > 0.7 ? 5 : rand() > 0.35 ? 3 : 2;
    if (bx + barW <= barcodeX + barcodeW) {
      ctx.fillRect(bx, y, barW, barH);
    }
    bx += barW + gapW;
  }

  y += barH + 26;
  ctx.textAlign = "center";
  ctx.font = mono(17, "600");
  ctx.fillText("0 482910 384712 90421", width / 2, y);

  y += 44;
  ctx.font = mono(19, "700");
  ctx.fillText("THANK YOU FOR SHOPPING WITH US!", width / 2, y);
  y += 28;
  ctx.font = mono(16, "500");
  ctx.fillStyle = "#334155";
  ctx.fillText("Keep this receipt for returns within 30 days.", width / 2, y);

  return { canvas, ctx, width, height, total };
}

export function generateSyntheticReceiptFrames(
  config: SyntheticReceiptConfig
): SyntheticReceiptBundle {
  const {
    itemCount,
    width,
    frameHeight,
    overlapRatio,
    simulateJitter,
    jitterPx,
    includeDuplicateFrame,
  } = config;

  const { canvas, ctx, height, total } = drawReceiptCanvas(width, itemCount);
  const groundTruthDataUrl = canvas.toDataURL("image/png");

  const rand = seededRandom(987654321 + itemCount * 13);
  const baseStep = Math.max(
    40,
    Math.round(frameHeight * (1 - Math.min(Math.max(overlapRatio, 0.2), 0.75)))
  );

  const frames: RgbaFrame[] = [];
  let maxAbsDx = 0;

  // Prepare reusable frame extraction canvas when applying horizontal jitter
  const sliceCanvas = document.createElement("canvas");
  sliceCanvas.width = width;
  sliceCanvas.height = frameHeight;
  const sliceCtx = sliceCanvas.getContext("2d", { willReadFrequently: true });
  if (!sliceCtx) {
    throw new Error("Could not acquire 2D canvas context for frame slicing.");
  }

  let y = 0;
  let frameIdx = 0;
  let currentDx = 0;

  while (y < height) {
    const isLast = y + frameHeight >= height;
    const captureY = isLast ? Math.max(0, height - frameHeight) : y;

    if (simulateJitter && frameIdx > 0) {
      const targetStep = (rand() - 0.5) * 2 * jitterPx;
      currentDx = Math.max(
        -jitterPx,
        Math.min(jitterPx, Math.round(currentDx * 0.35 + targetStep))
      );
      maxAbsDx = Math.max(maxAbsDx, Math.abs(currentDx));
    } else {
      currentDx = 0;
    }

    sliceCtx.fillStyle = "#e2e8f0";
    sliceCtx.fillRect(0, 0, width, frameHeight);
    sliceCtx.drawImage(
      canvas,
      0,
      captureY,
      width,
      frameHeight,
      currentDx,
      0,
      width,
      frameHeight
    );

    const imageData = sliceCtx.getImageData(0, 0, width, frameHeight);
    frames.push({
      data: new Uint8ClampedArray(imageData.data),
      width,
      height: frameHeight,
      timestampMs: frameIdx * 200,
    });

    // Inject an intentional duplicate frame midway to verify dedupe logic
    if (includeDuplicateFrame && frameIdx === 2) {
      frames.push({
        data: new Uint8ClampedArray(imageData.data),
        width,
        height: frameHeight,
        timestampMs: frameIdx * 200 + 80,
      });
    }

    if (isLast) break;

    const speedJitter = simulateJitter ? Math.round((rand() - 0.5) * 28) : 0;
    y += Math.max(36, Math.min(Math.round(frameHeight * 0.55), baseStep + speedJitter));
    frameIdx++;
  }

  // Ensure ctx isn't unused warning
  void ctx;

  return {
    frames,
    groundTruthDataUrl,
    groundTruthWidth: width,
    groundTruthHeight: height,
    totalItems: itemCount,
    totalAmount: total,
    maxAbsDx,
  };
}
