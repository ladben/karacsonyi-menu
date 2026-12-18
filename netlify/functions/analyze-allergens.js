export default async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  try {
    const { dishName, ingredients } = await req.json();
    const apiKey = process.env.GEMINI_API_KEY;
    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;

    if (!apiKey || !supabaseUrl || !supabaseKey) {
      console.error("HIBA: Hiányzó környezeti változók!");
      return new Response(
        JSON.stringify({ error: "Hiányzó szerver beállítás (API kulcs vagy Supabase URL/kulcs)" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    // 1. Tagek dinamikus lekérése a Supabase-ből
    const tagsRes = await fetch(`${supabaseUrl}/rest/v1/tags?select=name,type,ai_rule&order=name.asc`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    });

    if (!tagsRes.ok) {
      const errText = await tagsRes.text();
      console.error("SUPABASE TAG HIBA:", errText);
      return new Response(
        JSON.stringify({ error: "Nem sikerült lekérni a címkéket az adatbázisból" }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    const allTags = await tagsRes.json();
    const allergens = allTags.filter((t) => t.type === "allergen");
    const dietary = allTags.filter((t) => t.type === "dietary");

    const allergenNames = allergens.map((t) => t.name);
    const dietaryNames = dietary.map((t) => t.name);

    const allergenRules = allergens
      .filter((t) => t.ai_rule)
      .map((t) => `- "${t.name}": ${t.ai_rule}`)
      .join("\n");

    const dietaryRules = dietary
      .filter((t) => t.ai_rule)
      .map((t) => `- "${t.name}": ${t.ai_rule}`)
      .join("\n");

    // 2. Dinamikus prompt összeállítása
    const prompt = `
Te egy élelmiszerbiztonsági és allergén-szakértő asszisztens vagy egy magyar karácsonyi ebédhez.
Elemezd az alábbi ételt és összetevőit:
Étel neve: ${dishName || "Nincs megadva"}
Összetevők: ${ingredients}

Feladatod:
1. Válaszd ki a releváns ALLERGÉN kategóriákat KIZÁRÓLAG ebből a listából:
${JSON.stringify(allergenNames)}

Allergén szabályok:
${allergenRules}

2. Válaszd ki az ÉTRENDI címkéket KIZÁRÓLAG ebből a listából:
${JSON.stringify(dietaryNames)}

Étrendi szabályok:
${dietaryRules}

3. Listázd ki a konkrét, pontos allergén összetevőket magyarul, kisbetűvel (pl. "búzaliszt", "laktózmentes vaj", "dió", "eritrit").

Válaszolj KIZÁRÓLAG érvényes JSON formátumban, markdown nélkül, pontosan ezzel a struktúrával:
{
  "badges": ["..."],
  "dietaryTags": ["..."],
  "specificAllergens": ["..."]
}
`;

    // 3. Gemini API hívása
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
          },
        }),
      }
    );

    const data = await response.json();

    if (!response.ok || data.error) {
      console.error("GEMINI API HIBA:", JSON.stringify(data));
      return new Response(
        JSON.stringify({ error: "Gemini API hiba", details: data }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleanJson = rawText.replace(/```json\s*|```/g, "").trim();
    const parsed = JSON.parse(cleanJson);

    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("SZERVER HIBA:", error.message);
    return new Response(
      JSON.stringify({ error: "Szerver hiba", details: error.message }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
};