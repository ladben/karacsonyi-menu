export default async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  try {
    const body = await req.json();
    const { dishName, ingredients } = body;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      console.error('HIBA: Hiányzik a GEMINI_API_KEY környezeti változó!');
      return new Response(JSON.stringify({ error: 'Hiányzó GEMINI_API_KEY' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const prompt = `
Te egy élelmiszerbiztonsági és allergén-szakértő asszisztens vagy egy magyar karácsonyi ebédhez.
Elemezd az alábbi ételt és összetevőit:
Étel neve: ${dishName || 'Nincs megadva'}
Összetevők: ${ingredients}

Feladatod:
1. Válaszd ki a releváns ALLERGÉN kategóriákat KIZÁRÓLAG ebből a listából:
["Alkohol", "Cukor", "Diófélék / Magvak", "Élesztő", "Glutén", "Hal / Tengeri", "Laktóz", "Mustár", "Szezámmag", "Szója", "Tej (tejfehérje)", "Tojás", "Zeller"]

Allergén szabályok:
- Normál tejtermékeknél (vaj, tej, tejszín, sajt, túró, mascarpone) MINDKETTŐT jelöld: "Tej (tejfehérje)" ÉS "Laktóz".
- Ha az összetevő kifejezetten "laktózmentes" tejtermék, akkor CSAK a "Tej (tejfehérje)" badge-et jelöld, a "Laktóz"-t NE!
- Növényi helyettesítőknél (kókusztej, zabtejszín, margarin) egyiket se jelöld.
- Ha van benne élesztő, jelöld az "Élesztő"-t (sütőpor nem élesztő).

2. Válaszd ki az ÉTRENDI címkéket KIZÁRÓLAG ebből a listából:
["Vegán", "Vegetáriánus"]

Étrendi szabályok:
- "Vegán": Ha SEMMILYEN állati eredetű összetevő nincs benne (nincs hús, hal, tejtermék, tojás, méz, zselatin). Ha egy étel Vegán, akkor egyben "Vegetáriánus" is, tehát jelöld MINDKETTŐT!
- "Vegetáriánus": Ha nincs benne hús, baromfi vagy hal/tengeri herkentyű (tej, tojás, méz lehet benne).
- "Csípős / Pikáns": Ha van benne chili, erőspaprika, cayenne bors, erős pista, jalapeno stb.

3. Listázd ki a konkrét, pontos allergén összetevőket magyarul, kisbetűvel (pl. "búzaliszt", "laktózmentes vaj", "dió").

Válaszolj KIZÁRÓLAG érvényes JSON formátumban, markdown nélkül, pontosan ezzel a struktúrával:
{
  "badges": ["..."],
  "dietaryTags": ["..."],
  "specificAllergens": ["..."]
}
`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
          },
        }),
      },
    );

    const data = await response.json();

    if (!response.ok || data.error) {
      console.error('GEMINI API HIBA:', JSON.stringify(data));
      return new Response(
        JSON.stringify({ error: 'Gemini API hiba', details: data }),
        { status: 500, headers: { 'Content-Type': 'application/json' } },
      );
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanJson = rawText.replace(/```json\s*|```/g, '').trim();
    const parsed = JSON.parse(cleanJson);

    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('SZERVER HIBA:', error.message);
    return new Response(
      JSON.stringify({ error: 'Szerver hiba', details: error.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }
};
