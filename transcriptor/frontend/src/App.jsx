import { useRef, useState } from "react";

export default function App() {
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [recording, setRecording] = useState(false);
  const recorder = useRef(null);
  const chunks = useRef([]);

  async function send(file) {
    setStatus("جاري التفريغ... ممكن ياخد وقت للملفات الطويلة");
    setText("");
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/meetings", { method: "POST", body: form });
    const body = await res.json();
    if (!res.ok) return setStatus("حصلت مشكلة: " + (body.detail || res.status));
    setText(body.text);
    setStatus("تم");
  }

  async function start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    chunks.current = [];
    rec.ondataavailable = (e) => chunks.current.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      send(new File(chunks.current, "recording.webm", { type: "audio/webm" }));
    };
    rec.start();
    recorder.current = rec;
    setRecording(true);
  }

  function stop() {
    recorder.current.stop();
    setRecording(false);
  }

  return (
    <main style={{ maxWidth: 720, margin: "2rem auto", fontFamily: "sans-serif" }}>
      <h1>تفريغ الاجتماعات بالعربي</h1>
      <p>
        <input type="file" accept="audio/*,video/mp4"
               onChange={(e) => e.target.files[0] && send(e.target.files[0])} />
      </p>
      <p>
        {recording
          ? <button onClick={stop}>إيقاف التسجيل</button>
          : <button onClick={start}>سجّل من الميكروفون</button>}
      </p>
      <p>{status}</p>
      <textarea value={text} readOnly rows={18} style={{ width: "100%" }} />
    </main>
  );
}
