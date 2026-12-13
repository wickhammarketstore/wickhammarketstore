"use client";

import { useEffect, useState } from "react";
import { supabase, errorMessage } from "@/lib/supabase";
import { useStore, usePageTitle } from "@/lib/store-config";
import { cloudinaryImage } from "@/lib/format";
import { uploadProductPhoto } from "@/lib/upload";
import { Spinner } from "@/components/Guards";

type Photo = { url: string; caption?: string };

/** Staff: the shop's photo gallery (Gallery page and "Inside the shop" on the home page). */
export default function AdminGallery() {
  usePageTitle("Gallery");
  const { store } = useStore();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [saved, setSaved] = useState<string>("[]");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Read the gallery fresh (the copy loaded with the page may be out of date).
  useEffect(() => {
    if (!store) return;
    supabase.from("stores").select("gallery").eq("id", store.id).single().then(({ data, error }) => {
      if (error) { setError(errorMessage(error)); return; }
      const g = ((data?.gallery as Photo[]) ?? []).filter((p) => p?.url);
      setPhotos(g);
      setSaved(JSON.stringify(g));
    });
  }, [store]);

  if (!store || photos === null) return error ? <div className="notice error">{error}</div> : <Spinner />;
  const dirty = JSON.stringify(photos) !== saved;

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null); setDone(null);
    const added: Photo[] = [];
    for (const [k, f] of [...files].entries()) {
      setBusy(`Uploading ${k + 1} of ${files.length}…`);
      try {
        const name = `${f.name.replace(/\.[^.]+$/, "")}-${Date.now().toString(36)}`;
        added.push({ url: await uploadProductPhoto(f, name, "gallery"), caption: "" });
      } catch (e) {
        setError(`${f.name}: ${(e as Error).message}`);
      }
    }
    setBusy(null);
    if (added.length) setPhotos((p) => [...(p ?? []), ...added]);
  }

  const move = (i: number, by: number) => setPhotos((p) => {
    const next = [...(p ?? [])];
    const j = i + by;
    if (j < 0 || j >= next.length) return next;
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  async function save() {
    setBusy("Saving…"); setError(null); setDone(null);
    const clean = (photos ?? []).map((p) => (p.caption?.trim() ? { url: p.url, caption: p.caption.trim() } : { url: p.url }));
    const { error } = await supabase.from("stores").update({ gallery: clean }).eq("id", store!.id);
    setBusy(null);
    if (error) { setError(errorMessage(error)); return; }
    setPhotos(clean);
    setSaved(JSON.stringify(clean));
    setDone("Gallery saved. Customers see the change when they next open the site.");
  }

  return (
    <div className="stack admin-gallery">
      <div className="row spread">
        <div>
          <h1 style={{ margin: 0 }}>Gallery</h1>
          <p className="muted" style={{ margin: "0.2rem 0 0" }}>
            Photos of the shop, shown on the Gallery page and in &quot;Inside the shop&quot; on the home page (the first ones are shown there). Changes are saved when you press Save.
          </p>
        </div>
        <a className="btn secondary" href="/gallery" target="_blank" rel="noopener">View gallery</a>
        <button className="btn" onClick={save} disabled={!!busy || !dirty}>{busy === "Saving…" ? "Saving…" : "Save gallery"}</button>
      </div>

      <label className={`import-drop ${busy ? "busy" : ""}`}>
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={!!busy}
          onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <strong>{busy && busy !== "Saving…" ? busy : "Add photos"}</strong>
        <span className="muted small">JPG, PNG or WebP, up to 5 MB each. You can pick several at once.</span>
      </label>

      {error ? <div className="notice error">{error}</div> : null}
      {done ? <div className="notice success">{done}</div> : null}
      {dirty ? <div className="notice info">You have unsaved changes.</div> : null}

      {photos.length ? (
        <ul className="ag-grid">
          {photos.map((p, i) => (
            <li key={p.url} className="card ag-item">
              <img src={cloudinaryImage(p.url, { width: 480, height: 360, crop: "fill" })} alt={p.caption || `Photo ${i + 1}`} loading="lazy" />
              <div className="field" style={{ margin: 0 }}>
                <label htmlFor={`cap-${i}`}>Caption</label>
                <input id={`cap-${i}`} value={p.caption ?? ""} maxLength={120} placeholder="e.g. Fresh bread every morning"
                  onChange={(e) => setPhotos((ps) => (ps ?? []).map((x, k) => (k === i ? { ...x, caption: e.target.value } : x)))} />
              </div>
              <div className="row">
                <button className="btn secondary small" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move photo ${i + 1} earlier`}>←</button>
                <button className="btn secondary small" onClick={() => move(i, 1)} disabled={i === photos.length - 1} aria-label={`Move photo ${i + 1} later`}>→</button>
                <span className="muted small">{i + 1} of {photos.length}</span>
                <button className="btn secondary small" style={{ marginLeft: "auto" }}
                  onClick={() => { if (window.confirm("Remove this photo from the gallery?")) setPhotos((ps) => (ps ?? []).filter((_, k) => k !== i)); }}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No photos yet.</p>
      )}
    </div>
  );
}
