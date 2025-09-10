import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";
import OpenAI from "openai";
import dotenv from "dotenv";

import fetch, { Headers, Request, Response, FormData } from "node-fetch";

// Polyfill ל־Node
globalThis.fetch = fetch;
globalThis.Headers = Headers;
globalThis.Request = Request;
globalThis.Response = Response;
globalThis.FormData = FormData;

const app = express();
app.use(cors({ origin: "*" }));

const upload = multer({ dest: "uploads/" });
dotenv.config();

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// נקודת קצה שמקבלת קול מהמשתמש
app.post("/voice", upload.single("audio"), async (req, res) => {
  let transcription;

  try {
    console.log("[Step 1] התחלת המרת הקול לטקסט");

    transcription = await openai.audio.transcriptions.create({
      file: fs.createReadStream(req.file.path),
      model: "whisper-1",
    });

    console.log("[Step 2] תוצאה מהשירות:", transcription.text);

    const userText = transcription.text;
    console.log("[Step 3] שליחת הטקסט ל-GPT:", userText);

    const chat = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "אתה עוזר קולי." },
        { role: "user", content: userText },
      ],
    });

    const replyText = chat.choices[0].message.content;
    console.log("[Step 4] תגובת GPT:", replyText);

    console.log("[Step 5] המרת הטקסט חזרה לקול");
    const speechResponse = await openai.audio.speech.create({
      model: "gpt-4o-mini-tts",
      voice: "alloy",
      input: replyText,
    });

    const buffer = Buffer.from(await speechResponse.arrayBuffer());

    res.setHeader("Content-Type", "audio/mpeg");
    res.send(buffer);

    console.log("[Step 6] סיום ושליחת הקובץ למשתמש");
  } catch (err) {
    console.error("[Error] קרתה שגיאה בעיבוד הקול:", err);
    res.status(500).send("שגיאה בעיבוד הקול");
  } finally {
    // ניקוי הקובץ הזמני מהשרת
    if (req.file && req.file.path) {
      fs.unlink(req.file.path, (err) => {
        if (err)
          console.error("[Cleanup Error] לא הצלחנו למחוק את הקובץ:", err);
        else console.log("[Cleanup] הקובץ הזמני נמחק בהצלחה");
      });
    }
  }
});

app.listen(3000, () => {
  console.log("running on http://localhost:3000");
});
