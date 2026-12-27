import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({});

const RECEIPT_PROMPT = `
You are a grocery receipt parser for a price-comparison app.
Extract the store metadata and purchased grocery line items from the receipt image.

Rules:
- Expand common store abbreviations when clear (e.g., "GV 2% MLK GAL" -> "Great Value 2% Milk, 1 gal"), while preserving raw_text.
- If a multi-buy discount or coupon applies, reflect the net paid unit price or record discounts separately rather than inventing prices.
- Ignore payment card last-4 digits, loyalty IDs, cashier names, phone numbers, and tax/footer promos.
- If a field is unreadable or missing, return null instead of guessing.
- Use ISO dates (YYYY-MM-DD) when visible.
`.trim();

const receiptSchema = {
  type: "OBJECT",
  properties: {
    store_name: { type: "STRING", nullable: true },
    store_zip: { type: "STRING", nullable: true },
    purchase_date: { type: "STRING", nullable: true },
    total: { type: "NUMBER", nullable: true },
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          raw_text: { type: "STRING" },
          normalized_name: { type: "STRING" },
          quantity: { type: "NUMBER" },
          unit_price: { type: "NUMBER" },
          line_total: { type: "NUMBER" },
        },
        required: ["raw_text", "normalized_name", "quantity", "unit_price", "line_total"],
      },
    },
  },
  required: ["store_name", "items", "total"],
};

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { imageBase64, mimeType = "image/jpeg" } = req.body || {};
    if (!imageBase64) {
      return res.status(400).json({ error: "Missing imageBase64" });
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          inlineData: {
            data: imageBase64,
            mimeType,
          },
        },
        RECEIPT_PROMPT,
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: receiptSchema,
        temperature: 0.1,
      },
    });

    const parsed = JSON.parse(response.text);
    return res.status(200).json(parsed);
  } catch (err) {
    console.error("Receipt parse failed:", err);
    return res.status(500).json({ error: "Failed to parse receipt" });
  }
}
