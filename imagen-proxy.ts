// Puente local hacia la generación de imágenes de Gemini (retratos de los personajes que nacen en la partida).
// La clave (GEMINI_API_KEY en .env.local) solo vive en el servidor de Vite: el navegador pide /api/imagen con un id y
// una descripción, y recibe la URL del retrato. Cada retrato se pinta UNA vez y se guarda en data/retratos/ (fuera
// del repo, con la partida): pedirlo de nuevo no cuesta nada. Para que todos tengan el mismo estilo que las
// ilustraciones del juego, se le pasan como referencia algunos retratos de public/retratos/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { IncomingMessage, ServerResponse } from "http";
import type { Plugin } from "vite";
import { enRaras, imagenesEnUso, limpiarCache } from "./cache-util.ts";

const MODEL_DEF = "gemini-3.1-flash-image";
const REVISOR_DEF = "gemini-flash-latest"; // 👁 el que mira cada cuadro antes de darlo por bueno (GEMINI_REVIEW_MODEL lo cambia) // GEMINI_IMAGE_MODEL lo cambia (p. ej. gemini-3-pro-image, más fino y más caro)
const REFS = ["ysolda.jpg", "llama.jpg", "circe.jpg"]; // el estilo de la casa
const REFS_ESCENA = ["palacio.jpg", "comedor.jpg"]; // estancias: el estilo de las escenas
const STYLE_ESCENA =
  "A cinematic illustration in EXACTLY the same art style, palette, brushwork and lighting as the style reference images (the first ones): grimdark gothic sci-fi oil painting, candlelight, fire and forge glow, deep reds and blacks, dramatic chiaroscuro, rich detail. If character reference portraits are given after them, those characters must look exactly like their portraits (face, hair colour, hair style, skin). The style reference images show other people: use them ONLY for style and never copy their faces, hair or bodies. Original scene, no text, no letters, no logos, no watermark, no frame.";
const STYLE =
  "Painted portrait in EXACTLY the same art style, palette and lighting as the reference images: grimdark gothic sci-fi oil painting, candlelight and forge glow, deep reds and blacks, dramatic chiaroscuro, head and shoulders, looking at the viewer, rich detail. Original character, no text, no logos, no watermark, no frame.";

function readBody(req: IncomingMessage, limit = 20_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const parts: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("request too large"));
        req.destroy();
      } else parts.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(parts).toString("utf8")));
    req.on("error", reject);
  });
}
const send = (res: ServerResponse, code: number, data: unknown) => {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
};

export function imagenProxy(
  root: string,
  initialKey?: string,
  initialModel?: string,
): Plugin {
  const dir = join(root, "data", "retratos");
  const getKey = () =>
    process.env.GEMINI_API_KEY?.trim() || initialKey?.trim() || undefined;
  const model = () =>
    process.env.GEMINI_IMAGE_MODEL?.trim() || initialModel?.trim() || MODEL_DEF;
  const revisor = () => process.env.GEMINI_REVIEW_MODEL?.trim() || REVISOR_DEF;
  const enCurso = new Map<string, Promise<string | null>>(); // dos peticiones del mismo retrato: se pinta una vez
  // tope de tamaño (por defecto 2 GB, sin caducidad) y nunca se borra lo que un guardado todavía enseña
  const mantener = enRaras(() => {
    const usadas = imagenesEnUso(join(root, "data"));
    limpiarCache(dir, {
      maxBytes: (Number(process.env.AW_IMG_CACHE_MB) || 2048) * 1_048_576,
      maxAgeMs: (Number(process.env.AW_IMG_CACHE_DAYS) || 0) * 86_400_000,
      protegido: (n) => usadas.has(n),
    });
  }, 60_000);
  const file = (id: string) =>
    ["png", "jpg", "webp"]
      .map((e) => join(dir, `${id}.${e}`))
      .find((f) => existsSync(f));

  // previa: el cuadro anterior de la misma escena (ya en data/retratos), para que personajes, ropa y lugar sigan siendo los mismos
  const generar = async (
    key: string,
    prompt: string,
    escena: boolean,
    caras: string[],
    estancia?: string,
    previa?: string,
  ): Promise<{ data: string; mime: string } | null> => {
    const inline = (f: string) => ({
      inline_data: {
        mime_type: "image/jpeg",
        data: readFileSync(f).toString("base64"),
      },
    });
    const room =
      estancia && join(root, "public", "estancias", `${estancia}.jpg`);
    const hasRoom = !!room && existsSync(room);
    const faces = caras.filter((c) =>
      existsSync(join(root, "public", "retratos", `${c}.jpg`)),
    );
    const prev = escena && previa ? join(dir, previa) : undefined;
    const hasPrev = !!prev && existsSync(prev);
    const prevRef = hasPrev ? [prev!] : [];
    const refs = hasRoom
      ? [
          inline(room),
          ...prevRef.map(inline),
          ...faces.map((c) =>
            inline(join(root, "public", "retratos", `${c}.jpg`)),
          ),
        ]
      : (escena
          ? [
              ...REFS_ESCENA.map((f) => join(root, "public", "estancias", f)),
              ...prevRef,
              ...faces.map((c) => join(root, "public", "retratos", `${c}.jpg`)),
            ]
          : REFS.map((f) => join(root, "public", "retratos", f))
        )
          .filter((f) => existsSync(f))
          .map(inline);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 120_000);
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: escena
                      ? `${STYLE_ESCENA}\n\nScene: ${prompt}${hasRoom ? "\nThe first image is the actual room: preserve its architecture, furnishings and atmosphere, but IGNORE any people in it: paint only the people named in the brief." : ""}${hasPrev ? `\nThe ${hasRoom ? "second" : "next"} image (after the ${hasRoom ? "room" : "style references"}) is the MASTER SHOT of this same scene: keep exactly the same characters (faces, hair, skin, clothes, bodies), the same place, furniture layout and lighting, and everyone at the SAME seats and positions as in it (unless the text says someone moved); this new image is another camera angle or a closer framing inside that same staging.` : ""}${faces.length ? `\nCharacters with reference portraits, in order: ${faces.join(", ")}.` : ""}`
                      : `${STYLE}\n\nCharacter: ${prompt}`,
                  },
                  ...refs,
                ],
              },
            ],
            generationConfig: {
              responseModalities: ["IMAGE"],
              imageConfig: { aspectRatio: escena ? "16:9" : "1:1" },
            },
          }),
          signal: ctrl.signal,
        },
      );
      const d = (await r.json().catch(() => null)) as {
        candidates?: {
          content?: {
            parts?: {
              inlineData?: { mimeType?: string; data?: string };
              inline_data?: { mime_type?: string; data?: string };
            }[];
          };
        }[];
        error?: { message?: string };
      } | null;
      if (!r.ok) {
        console.warn(
          `[imagen] Gemini ${r.status}: ${d?.error?.message ?? ""}`.slice(
            0,
            300,
          ),
        );
        return null;
      }
      const part = d?.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data || p.inline_data?.data,
      );
      const data = part?.inlineData?.data ?? part?.inline_data?.data;
      if (!data) return null;
      return {
        data,
        mime:
          part?.inlineData?.mimeType ??
          part?.inline_data?.mime_type ??
          "image/png",
      };
    } catch (e) {
      console.warn("[imagen]", (e as Error).message);
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  // 👁 EL REVISOR: otro modelo mira el cuadro con el encargo y los retratos delante y dice si tiene fallos claros (gente
  // repetida o que falta, manos o armas de más, cuerpos rotos, caras que no son, letras). Si no puede revisar, se acepta.
  const revisar = async (
    key: string,
    img: { data: string; mime: string },
    prompt: string,
    caras: string[],
  ): Promise<{ fallos: string; grave: number } | null> => {
    const faces = caras.filter((c) =>
      existsSync(join(root, "public", "retratos", `${c}.jpg`)),
    );
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45_000);
    const pide = `You are the continuity supervisor of a film. The FIRST image is a freshly painted frame; ${faces.length ? `the next ${faces.length} image(s) are the reference portraits of: ${faces.join(", ")} (in that order)` : "there are no reference portraits"}. The brief it was painted from:
<<<${prompt.slice(0, 2500)}>>>
Reject the frame ONLY for clear, noticeable defects a viewer would spot: a named character duplicated (the same person twice); a character who must be in frame missing; a face clearly not matching its reference portrait; extra or missing limbs, hands or fingers, merged or broken bodies; impossible duplicated objects (two weapons in one hand, a floating extra weapon); readable text, letters, logos or watermark; the scene clearly contradicting the brief (wrong place, people in other seats than the brief says, wrong action). ${/fully clothed/.test(prompt) ? 'ALSO reject (grave 9) anyone nude, half-undressed, with bare torso, cleavage or revealing clothes, or wearing a different outfit than the brief gives, or any extra unnamed person the brief excludes. ' : ''}Ignore artistic style, small details and minor imperfections. Reply ONLY JSON: {"ok": true} or {"ok": false, "fallos": "short list of the defects, in English, concrete (what and where)", "grave": 1-10 how bad it looks to a viewer (10 = a main character missing or duplicated, or a broken body; 2 = a slightly wrong gesture)}`;
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${revisor()}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: pide },
                  { inline_data: { mime_type: img.mime, data: img.data } },
                  ...faces.map((c) => ({
                    inline_data: {
                      mime_type: "image/jpeg",
                      data: readFileSync(
                        join(root, "public", "retratos", `${c}.jpg`),
                      ).toString("base64"),
                    },
                  })),
                ],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.1,
            },
          }),
          signal: ctrl.signal,
        },
      );
      const d = (await r.json().catch(() => null)) as {
        candidates?: {
          content?: { parts?: { text?: string; thought?: boolean }[] };
        }[];
      } | null;
      const t =
        d?.candidates?.[0]?.content?.parts
          ?.filter((p) => !p.thought)
          .map((p) => p.text ?? "")
          .join("") ?? "";
      const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)) as {
        ok?: boolean;
        fallos?: string;
        grave?: number;
      };
      return j.ok === false
        ? {
            fallos: String(j.fallos ?? "defects").slice(0, 600),
            grave: Number(j.grave) || 5,
          }
        : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
  const guardar = (id: string, img: { data: string; mime: string }) => {
    const ext = img.mime.includes("jpeg")
      ? "jpg"
      : img.mime.includes("webp")
        ? "webp"
        : "png";
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${id}.${ext}`), Buffer.from(img.data, "base64"));
    mantener();
    return `/api/imagen/${id}.${ext}`;
  };
  // pinta, revisa (solo escenas) y, si hay fallos, repinta UNA vez señalándolos; si el segundo también falla, se queda con él
  const pintar = async (
    id: string,
    prompt: string,
    escena: boolean,
    caras: string[],
    estancia?: string,
    previa?: string,
  ): Promise<string | null> => {
    const key = getKey();
    if (!key) return null;
    const a = await generar(key, prompt, escena, caras, estancia, previa);
    if (!a || !escena || process.env.AW_IMG_REVIEW === "0")
      return a ? guardar(id, a) : null;
    const ra = await revisar(key, a, prompt, caras);
    if (!ra) return guardar(id, a);
    console.warn(
      `[imagen] 👁 ${id} (${ra.grave}/10) repintado: ${ra.fallos}`.slice(0, 400),
    );
    const b = await generar(
      key,
      `${prompt}\nIMPORTANT: a previous attempt was rejected for these defects, fix them: ${ra.fallos}. Keep EVERY character the brief puts in frame, each exactly once, and keep the place, seats and action of the brief.`,
      escena,
      caras,
      estancia,
      previa,
    );
    if (!b) return guardar(id, a);
    // el repintado también se mira: si vuelve a fallar, se queda el de fallos menos graves
    const rb = await revisar(key, b, prompt, caras);
    if (rb)
      console.warn(
        `[imagen] 👁 ${id} 2º intento (${rb.grave}/10): ${rb.fallos}`.slice(
          0,
          400,
        ),
      );
    return guardar(id, !rb || rb.grave <= ra.grave ? b : a);
  };

  const handler = async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ) => {
    if (!req.url?.startsWith("/api/imagen")) return next();
    // el retrato ya pintado
    const m = req.url.match(
      /^\/api\/imagen\/([a-z0-9_-]{1,60})\.(png|jpg|webp)$/i,
    );
    if (m && req.method === "GET") {
      const f = join(dir, `${m[1]}.${m[2]}`);
      if (!existsSync(f)) return send(res, 404, { error: "not found" });
      res.statusCode = 200;
      res.setHeader(
        "Content-Type",
        m[2] === "jpg" ? "image/jpeg" : `image/${m[2]}`,
      );
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      return res.end(readFileSync(f));
    }
    if (req.method === "GET")
      return send(res, 200, { ok: !!getKey(), model: model() });
    if (req.method !== "POST")
      return send(res, 405, { error: "method not allowed" });
    try {
      const body = JSON.parse(await readBody(req)) as {
        id?: string;
        prompt?: string;
        tipo?: string;
        caras?: unknown;
        estancia?: unknown;
        previa?: unknown;
      };
      const escena = body.tipo === "escena";
      const caras = (Array.isArray(body.caras) ? body.caras : [])
        .filter(
          (c): c is string =>
            typeof c === "string" && /^[a-z_-]{2,30}$/.test(c),
        )
        .slice(0, 3);
      const estancia =
        escena &&
        typeof body.estancia === "string" &&
        /^[a-z-]{2,30}$/.test(body.estancia)
          ? body.estancia
          : undefined;
      const previa =
        typeof body.previa === "string"
          ? body.previa
              .split("/")
              .pop()
              ?.match(/^[a-z0-9_-]{1,70}\.(png|jpg|webp)$/i)?.[0]
          : undefined;
      const id = String(body.id ?? "");
      const prompt = String(body.prompt ?? "").slice(0, 3000);
      if (!/^[a-z0-9_-]{1,60}$/i.test(id) || prompt.length < 10)
        return send(res, 400, { error: "invalid request" });
      const ya = file(id);
      if (ya)
        return send(res, 200, { url: `/api/imagen/${ya.split("/").pop()}` });
      if (!getKey())
        return send(res, 503, {
          error: "Missing GEMINI_API_KEY in .env.local",
        });
      if (!enCurso.has(id))
        enCurso.set(
          id,
          pintar(id, prompt, escena, caras, estancia, previa).finally(() =>
            setTimeout(() => enCurso.delete(id), 1000),
          ),
        );
      const url = await enCurso.get(id)!;
      return url
        ? send(res, 200, { url })
        : send(res, 502, { error: "no image" });
    } catch {
      return send(res, 400, { error: "invalid request" });
    }
  };
  return {
    name: "imagen-proxy",
    configureServer: (s) => void s.middlewares.use(handler),
    configurePreviewServer: (s) => void s.middlewares.use(handler),
  };
}
