"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import {
  Building2,
  Camera,
  Check,
  CircleHelp,
  ImagePlus,
  Info,
  LoaderCircle,
  MapPin,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { createIssue } from "@/lib/actions/issues";
import { BHOPAL_CENTER, CATEGORY_HINTS, CATEGORY_ICONS, MAX_PHOTO_BYTES } from "@/lib/constants";
import { LocationPicker, type PickedLocation } from "@/components/map/location-picker";
import { Button } from "@/components/ui/button";
import { Alert, inputClass } from "@/components/ui/field";
import type { Category, Department, FormState } from "@/lib/types";
import { cn } from "@/lib/utils";

const INITIAL: FormState = {};

export function ReportIssueForm({
  categories,
  departments,
  isSignedIn,
  isSupabaseReady,
}: {
  categories: Category[];
  departments: Department[];
  isSignedIn: boolean;
  isSupabaseReady: boolean;
}) {
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState<PickedLocation>({
    lat: BHOPAL_CENTER[0],
    lng: BHOPAL_CENTER[1],
    address: "MP Nagar, Bhopal",
    ward: "MP Nagar",
  });
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoClientErr, setPhotoClientErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedCategory = categories.find((c) => c.id === categoryId) ?? categories[0];
  const routedDept = departments.find((d) => d.id === selectedCategory?.default_department_id);

  // Wrap Server Action so the selected File in React state is ALWAYS attached to FormData,
  // even after validation retries or drag-and-drop selections where <input type="file"> resets.
  const submitWithPhoto = async (prev: FormState, formData: FormData) => {
    const existing = formData.get("photo");
    const hasValidFile = existing instanceof File && existing.size > 0;
    if (!hasValidFile && photoFile && photoFile.size > 0) {
      formData.set("photo", photoFile, photoFile.name);
    }
    return createIssue(prev, formData);
  };

  const [state, action, pending] = useActionState(submitWithPhoto, INITIAL);

  const handleFile = (file: File | undefined) => {
    setPhotoClientErr(null);
    if (!file) {
      setPhotoFile(null);
      setPhotoPreview(null);
      setPhotoName(null);
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoClientErr("Please choose a JPG, PNG or WebP image.");
      setPhotoFile(null);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoClientErr("Image exceeds 5 MB. Choose a smaller photo.");
      setPhotoFile(null);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setPhotoFile(file);
    setPhotoName(`${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB)`);
    const url = URL.createObjectURL(file);
    setPhotoPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
  };

  const clearPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null);
    setPhotoPreview(null);
    setPhotoName(null);
    setPhotoClientErr(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <form action={action} className="grid gap-8 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]" noValidate>
      {/* Hidden inputs submitted to Server Action */}
      <input type="hidden" name="categoryId" value={categoryId} />
      <input type="hidden" name="lat" value={location.lat} />
      <input type="hidden" name="lng" value={location.lng} />

      {/* ==================== Main form steps ==================== */}
      <div className="space-y-8">
        {!isSupabaseReady && (
          <Alert tone="warning">
            <strong>Interactive preview:</strong> You can test the map picker, GPS lookup, category routing and photo preview right now. Connect your Supabase project in <code className="font-mono text-xs">.env.local</code> to persist reports.
          </Alert>
        )}

        {isSupabaseReady && !isSignedIn && (
          <Alert tone="info">
            Please{" "}
            <Link href="/login?next=/issues/new" className="font-semibold underline">
              sign in
            </Link>{" "}
            before submitting your report.
          </Alert>
        )}

        {state.error && <Alert tone="error">{state.error}</Alert>}

        {/* Step 1: Category */}
        <section className="glass-civic rounded-3xl p-6 sm:p-8">
          <StepHeader
            step="01"
            title="What kind of civic issue is it?"
            subtitle="Choose a category so CiviTrack routes your ticket directly to the right Bhopal Municipal Corporation department."
          />

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {categories.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.slug] ?? CircleHelp;
              const active = cat.id === categoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  aria-pressed={active}
                  className={cn(
                    "group relative flex items-start gap-3.5 rounded-2xl p-4 text-left transition-all duration-200",
                    active
                      ? "bg-gradient-to-br from-[#B4233C] to-[#E85D75] text-white shadow-md ring-2 ring-[#B4233C]"
                      : "bg-[#FFF1F3]/85 text-[#30151B] ring-1 ring-inset ring-[rgba(180,35,60,0.16)] hover:bg-white/75 hover:ring-cyber-400/40",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-xl transition",
                      active ? "bg-gradient-to-br from-[#B4233C] to-[#E85D75] text-white" : "bg-[#FFF7F7] text-[#B4233C] ring-1 ring-[rgba(180,35,60,0.16)]",
                    )}
                  >
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">{cat.name}</span>
                      {active && <Check className="size-4 shrink-0 text-[#B4233C]" />}
                    </span>
                    <span className={cn("mt-0.5 block text-xs leading-relaxed", active ? "text-[#30151B]" : "text-[#765B62]")}>
                      {CATEGORY_HINTS[cat.slug] ?? "Civic maintenance issue"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {state.fieldErrors?.categoryId?.[0] && (
            <p className="mt-2 text-xs font-medium text-rose-600">{state.fieldErrors.categoryId[0]}</p>
          )}
        </section>

        {/* Step 2: Map Picker */}
        <section className="glass-civic rounded-3xl p-6 sm:p-8">
          <StepHeader
            step="02"
            title="Pin the exact spot in Bhopal"
            subtitle="Click anywhere on the map, drag the saffron marker, jump to a locality, or use your device GPS."
          />

          <div className="mt-6">
            <LocationPicker
              value={location}
              onChange={setLocation}
              error={state.fieldErrors?.lat?.[0] ?? state.fieldErrors?.lng?.[0]}
            />
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="ward" className="text-sm font-semibold text-[#30151B]">
                Locality / Ward
              </label>
              <input
                id="ward"
                name="ward"
                type="text"
                value={location.ward}
                onChange={(e) => setLocation({ ...location, ward: e.target.value })}
                placeholder="e.g. MP Nagar, Arera Colony, Ward 45"
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="address" className="text-sm font-semibold text-[#30151B]">
                Street / Landmark
              </label>
              <input
                id="address"
                name="address"
                type="text"
                value={location.address}
                onChange={(e) => setLocation({ ...location, address: e.target.value })}
                placeholder="Near Jyoti Talkies Square, Zone 1"
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Step 3: Details & Photo */}
        <section className="glass-civic rounded-3xl p-6 sm:p-8">
          <StepHeader
            step="03"
            title="Describe the problem & attach evidence"
            subtitle="Clear titles and an on-spot photograph help field engineers locate and resolve the issue faster."
          />

          <div className="mt-6 space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <label htmlFor="title" className="text-sm font-semibold text-[#30151B]">
                  Short summary <span className="text-[#B4233C]">*</span>
                </label>
                <span className="font-mono text-xs text-[#765B62]">{title.length}/120</span>
              </div>
              <input
                id="title"
                name="title"
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Deep pothole in middle lane near Board Office crossing"
                aria-invalid={state.fieldErrors?.title ? true : undefined}
                className={inputClass}
                required
              />
              {state.fieldErrors?.title?.[0] && (
                <p className="text-xs font-medium text-rose-600">{state.fieldErrors.title[0]}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <label htmlFor="description" className="text-sm font-semibold text-[#30151B]">
                  Detailed description <span className="text-[#B4233C]">*</span>
                </label>
                <span className="font-mono text-xs text-[#765B62]">{description.length}/2000</span>
              </div>
              <textarea
                id="description"
                name="description"
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mention how long it has been there, severity, nearby landmarks or safety risks for commuters…"
                aria-invalid={state.fieldErrors?.description ? true : undefined}
                className={cn(inputClass, "resize-y")}
                required
              />
              {state.fieldErrors?.description?.[0] && (
                <p className="text-xs font-medium text-[#B4233C]">{state.fieldErrors.description[0]}</p>
              )}
            </div>

            {/* Photo uploader */}
            <div className="space-y-2">
              <span className="block text-sm font-semibold text-[#30151B]">Photo evidence (optional, up to 5 MB)</span>

              <label
                htmlFor="photo-input"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f && fileRef.current) {
                    const dt = new DataTransfer();
                    dt.items.add(f);
                    fileRef.current.files = dt.files;
                    handleFile(f);
                  }
                }}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition",
                  photoPreview
                    ? "border-emerald-600/25 bg-emerald-50/90"
                    : "border-[rgba(180,35,60,0.16)] bg-[#FFF1F3]/85 hover:border-cyber-400/60 hover:bg-white/75",
                )}
              >
                {photoPreview ? (
                  <div className="w-full space-y-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoPreview}
                      alt="Selected issue preview"
                      className="mx-auto max-h-56 rounded-xl object-cover shadow-md ring-1 ring-[rgba(180,35,60,0.16)]"
                    />
                    <p className="truncate text-xs font-medium text-[#765B62]">{photoName}</p>
                  </div>
                ) : (
                  <>
                    <span className="grid size-12 place-items-center rounded-2xl bg-[rgba(220,38,60,0.10)] text-[#B4233C] ring-1 ring-[#B4233C]/30">
                      <ImagePlus className="size-6" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#30151B]">
                        Click to choose a photo <span className="font-normal text-[#765B62]">or drag &amp; drop</span>
                      </p>
                      <p className="mt-0.5 text-xs text-[#765B62]">JPG, PNG or WebP · Max 5 MB</p>
                    </div>
                  </>
                )}
                <input
                  ref={fileRef}
                  id="photo-input"
                  name="photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                  className="sr-only"
                />
              </label>

              {photoPreview && (
                <button
                  type="button"
                  onClick={clearPhoto}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B4233C] hover:text-[#B4233C]"
                >
                  <Trash2 className="size-3.5" /> Remove photo
                </button>
              )}

              {(photoClientErr || state.fieldErrors?.photo?.[0]) && (
                <p className="text-xs font-medium text-[#B4233C]">{photoClientErr ?? state.fieldErrors?.photo?.[0]}</p>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ==================== Live Ticket Preview Sidebar ==================== */}
      <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        <div className="glass-dark overflow-hidden rounded-3xl text-[#30151B]">
          <div className="tricolor h-1" />
          <div className="space-y-5 p-6">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(220,38,60,0.07)] px-2.5 py-1 text-[11px] font-semibold text-[#B4233C]">
                <Sparkles className="size-3" /> Live Docket Preview
              </span>
              <span className="font-mono text-xs text-[#765B62]">BMC · BHOPAL</span>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wider text-[#765B62] uppercase">
                {selectedCategory?.name ?? "Select category"}
              </p>
              <h3 className="font-display text-xl leading-snug font-bold text-[#30151B]">
                {title.trim() || "Your issue headline will appear here"}
              </h3>
              <p className="line-clamp-3 text-xs leading-relaxed text-[#765B62]">
                {description.trim() || "Add a clear description with nearby landmarks so the ward crew can locate it quickly."}
              </p>
            </div>

            <dl className="space-y-2.5 border-t border-[rgba(180,35,60,0.16)] pt-4 text-xs">
              <div className="flex items-start justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-[#765B62]">
                  <Building2 className="size-3.5 text-[#B4233C]" /> Auto-routed to
                </dt>
                <dd className="text-right font-semibold text-[#30151B]">{routedDept?.name ?? "BMC General Desk"}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-[#765B62]">
                  <MapPin className="size-3.5 text-[#B4233C]" /> Location
                </dt>
                <dd className="max-w-44 truncate text-right font-medium text-[#30151B]">
                  {location.ward || location.address || "Bhopal"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="flex items-center gap-1.5 text-[#765B62]">
                  <Camera className="size-3.5 text-[#B4233C]" /> Photo attached
                </dt>
                <dd className="font-semibold text-[#30151B]">{photoPreview ? "Yes" : "Optional"}</dd>
              </div>
            </dl>

            <Button type="submit" variant="accent" size="lg" className="w-full" disabled={pending}>
              {pending ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" /> Submitting ticket…
                </>
              ) : (
                <>
                  <Send className="size-4" /> Submit civic report
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="glass-civic rounded-2xl p-5 text-xs leading-relaxed text-[#765B62]">
          <p className="flex items-center gap-1.5 font-semibold text-[#30151B]">
            <Info className="size-4 text-[#B4233C]" /> What happens after you submit?
          </p>
          <ol className="mt-2.5 list-inside list-decimal space-y-1.5 text-[#765B62]">
            <li>A private docket ID is generated with a timestamped timeline and SLA target.</li>
            <li>Your attached photo is stored in private storage, visible only to you, your assigned officer, and BMC admins.</li>
            <li>Officials update status from Reported &rarr; Acknowledged &rarr; In progress &rarr; Resolved.</li>
          </ol>
        </div>
      </aside>
    </form>
  );
}

function StepHeader({ step, title, subtitle }: { step: string; title: string; subtitle: string }) {
  return (
    <div className="flex items-start gap-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[rgba(220,38,60,0.10)] font-mono text-sm font-bold text-[#B4233C] ring-1 ring-inset ring-[#B4233C]/30">
        {step}
      </span>
      <div>
        <h2 className="font-display text-xl font-bold text-[#30151B]">{title}</h2>
        <p className="mt-0.5 text-sm text-[#765B62]">{subtitle}</p>
      </div>
    </div>
  );
}
