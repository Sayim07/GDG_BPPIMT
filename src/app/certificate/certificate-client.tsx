"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Download,
  FileDown,
  Printer,
  Search,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  UserCheck,
  Ghost,
  Sparkles,
  ClipboardX,
  PencilLine,
  SearchX,
  Info,
  Clock,
  Share2,
  Copy,
  Check,
  ExternalLink,
} from "lucide-react";
import { exportCanvasToPdf } from "@/lib/pdf-export";

const FEMALE_FIRST_NAMES = new Set([
  "saquiya", "ritu", "shreya", "prajna", "soumily", "aisha", "prachi",
  "chandrima", "missmi", "meholi", "moubani", "srijoni", "srijani",
  "rupkatha", "dishu", "bristi", "srija", "surabhi", "pratyusha",
  "kumari", "riya", "nitzana", "adrija", "megha", "barmashri",
  "samoyita", "anushka", "abantika", "koushani", "manisha", "sayantini",
  "sushrita", "debadrita", "neha", "sanjula", "sayantani", "parna",
  "samriddhi", "sneha", "priya", "pooja", "tanvi", "khushi", "simran",
  "ananya", "ishita", "tanya", "divya", "aditi", "muskan", "kavya",
  "swati", "jyoti", "shruti", "aarohi", "disha", "palak", "tanisha"
]);

function detectGenderVibe(fullName: string): "slay" | "bulkup" {
  const parts = fullName.trim().toLowerCase().split(/\s+/);
  if (parts.length > 0 && FEMALE_FIRST_NAMES.has(parts[0])) return "slay";
  for (const p of parts) {
    if (["kumari", "priya", "muskan", "riya", "devi"].includes(p)) return "slay";
  }
  return "bulkup";
}

function getSlayCaption(cert: CertificateData) {
  if (cert.eventId === "gdg-run-dev-2026") {
    const team = cert.teamName ? `Team ${cert.teamName}` : "my squad";
    if (cert.certType === "Winners") {
      return `Certified WINNER at GDG Run Dev! 🏆💅✨

We did it! Competed in the 60-minute 4-Round Technical Relay with ${team} at GDG on Campus BPPIMT and took home the Winner title! 👑🚀

Big shoutout to @GDG on Campus BPPIMT for organizing such an intense, high-energy build challenge! 💻🌸

#GDGBPPIMT #GDGRunDev #GoogleDeveloperGroups #BPPIMT #HackathonWinner #SlayMode`;
    }
    return `Certified & slayed the 4-Round Technical Relay at GDG Run Dev! 💅✨

Just competed in GDG Run Dev with ${team} at GDG on Campus BPPIMT and earned my Certificate of Participation! 🌸🚀

Big shoutout to @GDG on Campus BPPIMT for 60 minutes of pure design, coding, deployment, and tech hustle! 💖💻

#GDGBPPIMT #GDGRunDev #GoogleDeveloperGroups #BPPIMT #SlayMode #StudentDeveloper`;
  }

  return `Certified and slaying as usual! 💅✨

Just wrapped up the workshop with GDG on Campus BPPIMT and secured my Certificate of Participation! 👑🌸

Big shoutout to the @GDG on Campus BPPIMT team for such a fun, high-energy session. We learned, we built, we slayed! 💖🚀

#GDGBPPIMT #GoogleDeveloperGroups #BPPIMT #SlayMode #StudentDeveloper #TechVibes`;
}

function getBulkupCaption(cert: CertificateData) {
  if (cert.eventId === "gdg-run-dev-2026") {
    const team = cert.teamName ? `Team ${cert.teamName}` : "my squad";
    if (cert.certType === "Winners") {
      return `60 minutes, 4 rounds, 1st place! 🏆🗿🔥

Officially crowned WINNER of GDG Run Dev with ${team} at GDG on Campus BPPIMT! From wireframe to live deployment and the final quiz — we cooked! 🚀💪

Huge thanks to @GDG on Campus BPPIMT for hosting an unforgettable technical relay! 💻✨

#GDGBPPIMT #GDGRunDev #GoogleDeveloperGroups #BPPIMT #HackathonWinner #TechFlex`;
    }
    return `60 minutes, 4 rounds, zero chill! 🗿🔥

Competed in GDG Run Dev (4-Round Technical Relay) with ${team} at GDG on Campus BPPIMT and unlocked my Certificate of Participation! 🚀💪

Big shoutout to @GDG on Campus BPPIMT for the crazy build sprint. Flex toh banta hai! 💻✨

#GDGBPPIMT #GDGRunDev #GoogleDeveloperGroups #BPPIMT #StudentDeveloper #TechFlex`;
  }

  return `Weekend pe so nahi rahe the, kuch cook kiya hai! 🗿🔥

Officially got my Certificate of Participation from GDG on Campus BPPIMT for the workshop! 🚀💪

Big shoutout to the @GDG on Campus BPPIMT team for the crazy session. Flex toh banta hai! 💻✨

#GDGBPPIMT #GoogleDeveloperGroups #BPPIMT #StudentDeveloper #TechFlex #DeveloperGrind`;
}

interface CertificateData {
  certId: string;
  eventId?: string;
  name: string;
  email: string;
  dept?: string;
  teamName?: string;
  certType?: string;
  eventName: string;
  eventDate: string;
  issuedDate: string;
  organizerName: string;
  organizerRole: string;
  chapterName: string;
}

export function CertificateClient() {
  const searchParams = useSearchParams();
  const eventIdParam = searchParams.get("eventId") || "";

  const [queryInput, setQueryInput] = useState("");
  const [lastSearched, setLastSearched] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [verifiedName, setVerifiedName] = useState<string | null>(null);
  const [verifiedMsg, setVerifiedMsg] = useState<string | null>(null);
  const [certificate, setCertificate] = useState<CertificateData | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [vibeMode, setVibeMode] = useState<"slay" | "bulkup">("bulkup");
  const [linkedinToast, setLinkedinToast] = useState(false);

  useEffect(() => {
    if (certificate?.name) {
      setVibeMode(detectGenderVibe(certificate.name));
    }
  }, [certificate]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Helper to render the official certificate on canvas
  const drawCertificate = useCallback((cert: CertificateData) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isRunDev = cert.eventId === "gdg-run-dev-2026";
    const isRunDevWinner = isRunDev && cert.certType === "Winners";

    const width = isRunDev ? 2010 : 2246;
    const height = isRunDev ? 1422 : 1588;
    canvas.width = width;
    canvas.height = height;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = isRunDevWinner
      ? "/images/rundev-winner-certificate.svg?v=2"
      : isRunDev
      ? "/images/rundev-participation-certificate.svg?v=2"
      : "/images/certificate-template.png";

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      if (isRunDev) {
        // Coordinates scaled 3x from 670x474 SVG viewBox -> 2010x1422 canvas
        const nameX = isRunDevWinner ? 1228 : 1247;
        const nameY = isRunDevWinner ? 672 : 666;
        const deptX = isRunDevWinner ? 461 : 511.5;
        const deptY = isRunDevWinner ? 753 : 747;
        const teamX = isRunDevWinner ? 1402 : 1431.75;
        const teamY = isRunDevWinner ? 753 : 747;

        const scriptFont = (size: number) =>
          `italic 600 ${size}px "Segoe Script", "Lucida Handwriting", "Brush Script MT", Georgia, cursive`;

        // Single Participant / Winner Name
        const displayName = cert.name;
        let fontSize = 54;
        ctx.font = scriptFont(fontSize);
        while (ctx.measureText(displayName).width > 1080 && fontSize > 28) {
          fontSize -= 2;
          ctx.font = scriptFont(fontSize);
        }
        ctx.fillStyle = "#10316F";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(displayName, nameX, nameY);

        // Department
        if (cert.dept) {
          ctx.font = scriptFont(32);
          ctx.fillText(cert.dept, deptX, deptY);
        }

        // Team Name
        if (cert.teamName) {
          let teamFont = 34;
          ctx.font = scriptFont(teamFont);
          while (ctx.measureText(cert.teamName).width > 340 && teamFont > 20) {
            teamFont -= 2;
            ctx.font = scriptFont(teamFont);
          }
          ctx.fillText(cert.teamName, teamX, teamY);
        }

        // Subtle Certificate ID at bottom-left
        ctx.save();
        ctx.font = '500 18px "Product Sans", system-ui, sans-serif';
        ctx.fillStyle = "rgba(100, 116, 139, 0.78)";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(`CERTIFICATE ID: ${cert.certId}`, 92, 1356);
        ctx.restore();
        return;
      }

      // Default event certificate template rendering
      const displayName = cert.name;
      let fontSize = 72;
      ctx.font = `bold ${fontSize}px "Product Sans", "Google Sans", system-ui, -apple-system, sans-serif`;

      while (ctx.measureText(displayName).width > 1250 && fontSize > 36) {
        fontSize -= 2;
        ctx.font = `bold ${fontSize}px "Product Sans", "Google Sans", system-ui, -apple-system, sans-serif`;
      }

      ctx.fillStyle = "#1E293B";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(displayName, 1123, 705);

      ctx.save();
      ctx.font = '500 15px "Product Sans", "Google Sans", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = "rgba(148, 163, 184, 0.72)";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`CERTIFICATE ID: ${cert.certId}`, 137, 1478);
      ctx.restore();
    };

    if (img.complete) {
      if (typeof document !== "undefined" && document.fonts) {
        document.fonts.ready.then(render);
      } else {
        render();
      }
    } else {
      img.onload = () => {
        if (typeof document !== "undefined" && document.fonts) {
          document.fonts.ready.then(render);
        } else {
          render();
        }
      };
    }
  }, []);

  // Redraw when certificate state updates
  useEffect(() => {
    if (certificate) {
      drawCertificate(certificate);
    }
  }, [certificate, drawCertificate]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryInput.trim();
    if (!trimmed) {
      setLastSearched("");
      setErrorMsg("Please enter your registered email address or full name.");
      setErrorCode("EMPTY_INPUT");
      return;
    }

    setLastSearched(trimmed);
    setLoading(true);
    setErrorMsg(null);
    setErrorCode(null);

    try {
      const res = await fetch("/api/certificate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: trimmed,
          email: trimmed,
          name: trimmed,
          eventId: eventIdParam,
        }),
      });

      const data = await res.json();

      if (res.ok && data.success && data.certificate) {
        setCertificate(data.certificate);
        setVerifiedName(null);
        setVerifiedMsg(null);
      } else if (data.code === "TEMPLATE_PENDING") {
        setCertificate(null);
        setErrorMsg(null);
        setErrorCode(null);
        setVerifiedName(data.attendeeName || trimmed);
        setVerifiedMsg(data.message);
      } else {
        setCertificate(null);
        setVerifiedName(null);
        setVerifiedMsg(null);
        setErrorMsg(data.message || "No verified attendee record found.");
        setErrorCode(data.code || "NOT_FOUND");
      }
    } catch (err) {
      console.error("Verification error:", err);
      setCertificate(null);
      setVerifiedName(null);
      setVerifiedMsg(null);
      setErrorMsg("Unable to connect to verification service. Please try again.");
      setErrorCode("NETWORK_ERROR");
    } finally {
      setLoading(false);
    }
  };

  const trackCertificateDownload = (format: "png" | "pdf") => {
    if (!certificate) return;
    fetch("/api/certificate/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        certId: certificate.certId,
        eventId: certificate.eventId || "gdg-bppimt-mc349m",
        eventName: certificate.eventName || "GDG Event Certificate",
        attendeeName: certificate.name,
        format,
      }),
    }).catch(() => {});
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !certificate) return;

    try {
      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      const safeName = certificate.name.replace(/[^a-zA-Z0-9]/g, "_");
      link.download = `GDG_Certificate_${safeName}_${certificate.certId}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      trackCertificateDownload("png");
    } catch (e) {
      console.error("Failed to download canvas PNG:", e);
      alert("Please right click on the certificate and choose 'Save Image As'.");
    }
  };

  const handleDownloadPdf = () => {
    const canvas = canvasRef.current;
    if (!canvas || !certificate) return;

    try {
      const safeName = certificate.name.replace(/[^a-zA-Z0-9]/g, "_");
      exportCanvasToPdf(canvas, `GDG_Certificate_${safeName}_${certificate.certId}.pdf`);
      trackCertificateDownload("pdf");
    } catch (e) {
      console.error("Failed to export PDF:", e);
      window.print();
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleReset = () => {
    setCertificate(null);
    setVerifiedName(null);
    setVerifiedMsg(null);
    setErrorMsg(null);
    setErrorCode(null);
    setLastSearched("");
    setQueryInput("");
  };

  const handleCopyCaption = () => {
    const caption = certificate
      ? vibeMode === "slay"
        ? getSlayCaption(certificate)
        : getBulkupCaption(certificate)
      : "";

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(caption);
    }
    setCopiedCaption(true);
    setTimeout(() => setCopiedCaption(false), 2500);
  };

  const handleShareLinkedIn = () => {
    // 1. Automatically trigger certificate download directly to their Downloads folder!
    handleDownloadPng();

    // 2. Automatically copy the tailored caption to clipboard!
    const caption = certificate
      ? vibeMode === "slay"
        ? getSlayCaption(certificate)
        : getBulkupCaption(certificate)
      : "";

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(caption);
    }

    setCopiedCaption(true);
    setLinkedinToast(true);
    setTimeout(() => setCopiedCaption(false), 3000);
    setTimeout(() => setLinkedinToast(false), 8000);

    // 3. Directly open LinkedIn with post composer active in a new tab!
    window.open("https://www.linkedin.com/feed/?shareActive=true", "_blank", "noopener,noreferrer");
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
      {/* Header Banner */}
      <header className="space-y-3 text-center sm:text-left no-print">
        <h1 className="font-heading text-3xl sm:text-5xl font-black text-black dark:text-white tracking-tight leading-tight">
          Event Certificate Hub
        </h1>
        <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 max-w-2xl font-medium">
          Enter your registered email address or your full name as submitted during attendance check-in to download your official Certificate of Participation in PNG or PDF format.
        </p>
      </header>

      {/* Search & Verification Input Card (Shown when not yet verified) */}
      {!certificate && (
        <section className="p-6 sm:p-8 rounded-2xl border-[2.5px] border-black dark:border-white/80 bg-white dark:bg-zinc-900 shadow-[6px_6px_0px_0px_#000] dark:shadow-[6px_6px_0px_0px_rgba(255,255,255,0.75)] space-y-6 no-print">
          <form onSubmit={handleVerify} className="space-y-4">
            <div>
              <label
                htmlFor="registeredQuery"
                className="block text-xs font-mono font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300 mb-2"
              >
                Registered Email Address or Full Name
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                  <UserCheck className="w-5 h-5" />
                </div>
                <input
                  id="registeredQuery"
                  type="text"
                  required
                  placeholder="e.g. Sayim Mullick or sayimmullick2005@gmail.com"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  disabled={loading}
                  className="w-full pl-11 pr-4 py-3.5 rounded-xl border-2 border-black dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-black dark:text-white font-medium text-sm sm:text-base focus:outline-none focus:border-[#4285F4] focus:ring-2 focus:ring-[#4285F4]/20 transition-all"
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={loading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl border-2 border-black bg-[#4285F4] hover:bg-[#3367D6] disabled:bg-zinc-400 text-white font-mono font-black text-xs sm:text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_#000] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_#000] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none transition-all cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Verifying Roster...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Check Attendance</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Attendance Verified Notice */}
          <AnimatePresence>
            {verifiedName && verifiedMsg && (
              <motion.div
                key="certificate-verified-box"
                initial={{ opacity: 0, scale: 0.98, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: -8 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="p-6 sm:p-7 rounded-2xl border-2 border-[#34A853] bg-[#E6F4EA] dark:bg-[#122416] text-[#137333] dark:text-green-200 shadow-[4px_4px_0px_0px_#34A853] space-y-4"
              >
                <div className="flex items-center gap-2 pb-2 border-b border-[#34A853]/20">
                  <CheckCircle2 className="w-5 h-5 text-[#34A853]" />
                  <span className="font-mono font-bold text-xs uppercase tracking-wider">
                    ATTENDANCE CONFIRMED &bull; {verifiedName}
                  </span>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                  {verifiedMsg}
                </p>
                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black dark:border-white/40 bg-white dark:bg-zinc-800 text-black dark:text-white font-mono text-xs font-bold shadow-xs hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Check Another Name</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Friendly Animated Error Message Box */}
          <AnimatePresence>
            {errorMsg && (
              <motion.div
                key="certificate-error-box"
                initial={{ opacity: 0, scale: 0.98, y: 12 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  y: 0,
                  x: [0, -6, 6, -4, 4, 0],
                }}
                exit={{ opacity: 0, scale: 0.98, y: -8 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className="p-6 sm:p-7 rounded-2xl border-2 border-black dark:border-white/30 bg-white dark:bg-zinc-800 shadow-[4px_4px_0px_0px_#000] dark:shadow-[4px_4px_0px_0px_rgba(255,255,255,0.2)] space-y-5"
              >
                {/* Top Status Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-700">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/60 text-xs sm:text-sm font-semibold">
                    <span className="inline-flex rounded-full h-2 w-2 bg-red-500" />
                    <span>
                      {errorCode === "NOT_ATTENDED"
                        ? "Attendance Not Marked"
                        : errorCode === "EMPTY_INPUT"
                        ? "Input Required"
                        : errorCode === "RATE_LIMITED"
                        ? "Too Many Requests"
                        : errorCode === "QUERY_TOO_LONG"
                        ? "Query Too Long"
                        : "Record Not Found"}
                    </span>
                  </div>

                  <span className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                    Need help? Check below
                  </span>
                </div>

                {/* Main Content with Line Icon */}
                <div className="flex items-start gap-4 sm:gap-5">
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-700/60 border-2 border-zinc-300 dark:border-zinc-600 flex items-center justify-center flex-shrink-0 text-zinc-700 dark:text-zinc-200">
                    {errorCode === "NOT_ATTENDED" ? (
                      <ClipboardX className="w-6 h-6" />
                    ) : errorCode === "EMPTY_INPUT" ? (
                      <PencilLine className="w-6 h-6" />
                    ) : (
                      <SearchX className="w-6 h-6" />
                    )}
                  </div>

                  <div className="space-y-3 flex-1">
                    <h4 className="text-lg sm:text-xl font-bold text-black dark:text-white leading-snug">
                      {errorCode === "NOT_ATTENDED"
                        ? "Attendance not recorded for this event"
                        : errorCode === "EMPTY_INPUT"
                        ? "Please enter your name or email first"
                        : errorCode === "RATE_LIMITED"
                        ? "Rate limit reached — please slow down"
                        : errorCode === "QUERY_TOO_LONG"
                        ? "Search query exceeds maximum length"
                        : "We couldn't find your name on the list"}
                    </h4>

                    <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {errorCode === "NOT_ATTENDED" ? (
                        <>
                          Your registration was found, but physical attendance check-in wasn&apos;t marked for this event. Certificates are issued exclusively to attendees who checked in at the venue.
                        </>
                      ) : errorCode === "EMPTY_INPUT" ? (
                        <>
                          Please enter your registered email address or your full name before clicking verify.
                        </>
                      ) : errorCode === "RATE_LIMITED" ? (
                        <>
                          Multiple requests were sent in a short time. Please wait about 60 seconds before submitting another verification attempt.
                        </>
                      ) : (
                        <>
                          We checked for{" "}
                          <span className="font-semibold text-black dark:text-white bg-zinc-100 dark:bg-zinc-700 px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-600 break-all">
                            &quot;{lastSearched || queryInput}&quot;
                          </span>
                          , but couldn&apos;t find an attendance record for this event.
                        </>
                      )}
                    </p>

                    {/* Normal, clear helpful checklist */}
                    {errorCode !== "EMPTY_INPUT" && (
                      <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-700 space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
                        <p className="font-semibold text-black dark:text-white flex items-center gap-2">
                          <Info className="w-4 h-4 text-zinc-600 dark:text-zinc-300 flex-shrink-0" />
                          <span>Quick things to double-check:</span>
                        </p>
                        <ul className="space-y-1.5 pl-6 list-disc">
                          <li>
                            <strong>Check for typos:</strong> Make sure there are no spelling mistakes or extra spaces in your email.
                          </li>
                          <li>
                            <strong>Try your registered email:</strong> If you registered with your college email or an alternate ID, try searching with that.
                          </li>
                          <li>
                            <strong>Try your full name:</strong> Enter your real full name as written during the event attendance check-in.
                          </li>
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                {/* Friendly Help Box */}
                <div className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 space-y-1">
                  <p className="font-bold text-sm sm:text-base text-black dark:text-white">
                    &quot;Wait, but I was definitely there!&quot; 🙋‍♂️
                  </p>
                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                    If you attended in person and think your attendance was missed, don&apos;t worry! Please reach out to our organizing team or community group to get it verified.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* Verified Certificate View */}
      {certificate && (
        <section className="space-y-6">
          {/* Success Banner & Actions Bar */}
          <div className="p-5 sm:p-6 rounded-2xl border-[2.5px] border-black dark:border-white/80 bg-[#E6F4EA] dark:bg-[#122416] shadow-[5px_5px_0px_0px_#000] dark:shadow-[5px_5px_0px_0px_rgba(255,255,255,0.7)] flex flex-col md:flex-row items-start md:items-center justify-between gap-4 no-print">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-[10px] font-mono font-black uppercase bg-[#34A853] text-white border border-black shadow-[1.5px_1.5px_0px_0px_#000]">
                <CheckCircle2 className="w-3 h-3 text-white" />
                <span>ATTENDANCE VERIFIED</span>
              </div>
              <h3 className="font-heading text-lg sm:text-xl font-black text-black dark:text-white">
                Certificate Ready for {certificate.name}
              </h3>
              <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 font-mono">
                Certificate ID: <span className="font-bold text-[#1967D2]">{certificate.certId}</span> • {certificate.eventName}
              </p>
            </div>

            <div className="w-full md:w-auto flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border-2 border-black bg-[#4285F4] hover:bg-[#3367D6] text-white font-mono font-bold text-xs uppercase tracking-wider shadow-[3px_3px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download PNG</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border-2 border-black bg-[#EA4335] hover:bg-[#d33426] text-white font-mono font-bold text-xs uppercase tracking-wider shadow-[3px_3px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>Download PDF</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-black bg-white dark:bg-zinc-800 text-black dark:text-white font-mono font-bold text-xs uppercase tracking-wider shadow-[3px_3px_0px_0px_#000] hover:bg-zinc-100 dark:hover:bg-zinc-700 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border-2 border-black bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-mono font-bold text-xs uppercase tracking-wider shadow-[2px_2px_0px_0px_#000] hover:bg-zinc-300 transition-all cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Check Another</span>
              </button>
            </div>
          </div>

          {/* Canvas Certificate Container */}
          <div className="certificate-print-area">
            <div className="relative w-full rounded-2xl border-[3px] border-black dark:border-white shadow-[8px_8px_0px_0px_#000] dark:shadow-[8px_8px_0px_0px_rgba(255,255,255,0.7)] bg-white overflow-hidden aspect-[2246/1588]">
              <canvas
                ref={canvasRef}
                width={2246}
                height={1588}
                className="w-full h-auto block select-none"
              />
            </div>
          </div>

          {/* Retro Gen-Z LinkedIn Flex Card */}
          <div className="p-6 sm:p-8 rounded-2xl border-[3px] border-black dark:border-white/90 bg-[#FFFDF0] dark:bg-[#161a23] shadow-[7px_7px_0px_0px_#000] dark:shadow-[7px_7px_0px_0px_rgba(255,255,255,0.8)] space-y-5 no-print relative overflow-hidden">
            {/* Top Bar: Retro Sticker Pills & Vibe Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {certificate.eventId === "gdg-run-dev-2026" ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#FFE600] text-black border-2 border-black shadow-[2px_2px_0px_0px_#000]">
                      <Sparkles className="w-3.5 h-3.5 text-black" />
                      <span>
                        {certificate.certType === "Winners"
                          ? "🏆 RUN DEV WINNER"
                          : "🚀 RUN DEV FINISHER"}
                      </span>
                    </span>
                    {certificate.teamName && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#34A853] text-white border-2 border-black shadow-[2px_2px_0px_0px_#000]">
                        <span>TEAM {certificate.teamName}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#4285F4] text-white border-2 border-black shadow-[2px_2px_0px_0px_#000]">
                      <span>4-ROUND RELAY</span>
                    </span>
                  </>
                ) : vibeMode === "slay" ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#FF69B4] text-white border-2 border-black shadow-[2px_2px_0px_0px_#000]">
                      <Sparkles className="w-3.5 h-3.5 text-white" />
                      <span>SLAY ERA ACTIVE 💅</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#FFE600] text-black border-2 border-black shadow-[2px_2px_0px_0px_#000]">
                      <span>SHE COOKED 👑</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#4285F4] text-white border-2 border-black shadow-[2px_2px_0px_0px_#000]">
                      <span>ACADEMIC WEAPON 🌸</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#FFE600] text-black border-2 border-black shadow-[2px_2px_0px_0px_#000]">
                      <Sparkles className="w-3.5 h-3.5 text-black" />
                      <span>PROOF OF GAINS 💪</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#34A853] text-white border-2 border-black shadow-[2px_2px_0px_0px_#000]">
                      <span>CHAD ENERGY 🗿</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-mono font-black uppercase bg-[#4285F4] text-white border-2 border-black shadow-[2px_2px_0px_0px_#000]">
                      <span>DEV GAINS UNLOCKED 🦍</span>
                    </span>
                  </>
                )}
              </div>

              {/* Interactive Vibe Switcher */}
              <div className="inline-flex items-center p-1 rounded-xl bg-black/5 dark:bg-white/10 border-2 border-black/30 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setVibeMode("bulkup")}
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-black uppercase tracking-wider transition-colors cursor-pointer ${
                    vibeMode === "bulkup"
                      ? "bg-[#34A853] text-white border border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-black dark:hover:text-white"
                  }`}
                >
                  💪 Bulkup Mode
                </button>
                <button
                  type="button"
                  onClick={() => setVibeMode("slay")}
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-black uppercase tracking-wider transition-colors cursor-pointer ${
                    vibeMode === "slay"
                      ? "bg-[#FF69B4] text-white border border-black shadow-[1.5px_1.5px_0px_0px_#000]"
                      : "text-zinc-600 dark:text-zinc-400 hover:text-black dark:hover:text-white"
                  }`}
                >
                  💅 Slay Mode
                </button>
              </div>
            </div>

            {/* Main Punchy Retro Heading & Subtext */}
            <div className="space-y-2">
              <h3 className="font-heading text-2xl sm:text-3xl font-black text-black dark:text-white tracking-tight leading-tight">
                {certificate.eventId === "gdg-run-dev-2026" && certificate.certType === "Winners"
                  ? vibeMode === "slay"
                    ? "Winner Era! LinkedIn pe flex toh banta hai, Queen! 🏆💅"
                    : "Champion! LinkedIn pe flex toh banta hai, Bhai! 🏆🔥"
                  : vibeMode === "slay"
                  ? "LinkedIn pe flex toh banta hai, Queen! 💅✨"
                  : "LinkedIn pe flex toh banta hai, Bhai! 🗿🔥"}
              </h3>
              <p className="text-sm sm:text-base text-zinc-800 dark:text-zinc-200 font-medium leading-relaxed max-w-2xl">
                {certificate.eventId === "gdg-run-dev-2026"
                  ? certificate.certType === "Winners"
                    ? `Team ${certificate.teamName || "RUNDEV001"} ke saath GDG Run Dev jeet ke Winner Certificate lia hai — ab ise Downloads folder me chupa ke mat rakho, LinkedIn pe dalo! 🏆🚀`
                    : `Team ${certificate.teamName || "squad"} ke saath GDG Run Dev 4-Round Relay compete karke certificate lia hai — ab ise LinkedIn pe dalo aur squad ko tag karo! 💻🚀`
                  : vibeMode === "slay"
                  ? "Itni mehnat se workshop attend karke certificate lia hai, ab ise Downloads folder me chupa ke mat rakho. LinkedIn pe dalo aur full slay karo! 💖🌸"
                  : "Itni mehnat se workshop attend karke certificate lia hai, ab ise Downloads folder me sadne mat do. LinkedIn pe dalo warna log sochenge weekend pe bas so rahe the! 😂💪"}
              </p>
            </div>

            {/* LinkedIn 1-Click Action Toast Banner */}
            <AnimatePresence>
              {linkedinToast && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  className="p-4 rounded-xl border-2 border-black bg-[#E6F4EA] dark:bg-[#132d18] text-[#137333] dark:text-[#81c995] font-mono text-xs sm:text-sm font-bold shadow-[3px_3px_0px_0px_#000] flex items-center gap-3"
                >
                  <Check className="w-5 h-5 flex-shrink-0 text-[#34A853]" />
                  <span>
                    🎉 Certificate downloaded &amp; Caption copied! Simply press <strong>Ctrl + V</strong> to paste and attach your certificate image on LinkedIn! 🚀
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Simple 2-Step LinkedIn Guide Box */}
            <div className="p-4 sm:p-5 rounded-xl border-2 border-black bg-white dark:bg-zinc-900 shadow-[3px_3px_0px_0px_#000] space-y-2.5">
              <p className="text-xs sm:text-sm font-bold font-mono text-black dark:text-white uppercase flex items-center gap-1.5">
                <span>💡 HOW TO POST IN 2 EASY STEPS:</span>
              </p>
              <div className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 font-medium space-y-1.5 leading-relaxed">
                <p>
                  1️⃣ Click <strong>&apos;Post on LinkedIn 🚀&apos;</strong> below — your certificate downloads instantly and the caption is copied to your clipboard.
                </p>
                <p>
                  2️⃣ On LinkedIn, simply press <strong>Ctrl + V</strong> to paste the caption, click the Photo icon 🖼️ to attach your downloaded certificate, and share!
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-zinc-200 dark:border-zinc-700">
                <span className="text-xs font-mono font-bold text-zinc-500 dark:text-zinc-400">
                  {vibeMode === "slay" ? "👑 Hashtags:" : "🗿 Hashtags:"}
                </span>
                {[
                  "#GDGBPPIMT",
                  "#GoogleDeveloperGroups",
                  "#BPPIMT",
                  vibeMode === "slay" ? "#SlayMode" : "#TechFlex",
                  vibeMode === "slay" ? "#WomenInTech" : "#StudentDeveloper",
                ].map((tag) => (
                  <span
                    key={tag}
                    className="inline-block px-2.5 py-0.5 rounded-lg text-xs font-mono font-black bg-[#E8F0FE] dark:bg-blue-950 text-[#1967D2] dark:text-blue-300 border border-black/30 shadow-[1px_1px_0px_0px_#000]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Action Buttons: 1-Click Share & Copy Caption */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleShareLinkedIn}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border-2 border-black bg-[#0A66C2] hover:bg-[#084e96] text-white font-mono font-black text-xs sm:text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-[transform,box-shadow,background-color] cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Post on LinkedIn 🚀</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </button>

              <button
                type="button"
                onClick={handleCopyCaption}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border-2 border-black bg-[#FFE600] hover:bg-[#eed700] text-black font-mono font-black text-xs sm:text-sm uppercase tracking-wider shadow-[4px_4px_0px_0px_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-[transform,box-shadow,background-color] cursor-pointer"
              >
                {copiedCaption ? (
                  <>
                    <Check className="w-4 h-4 text-[#34A853]" />
                    <span className="text-[#137333]">Caption Copied! 🔥</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy Caption Only 📋</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Print CSS to isolate certificate */}
      <style jsx global>{`
        @media print {
          body {
            background: white !important;
            color: black !important;
          }
          .no-print,
          header,
          footer,
          nav {
            display: none !important;
          }
          .certificate-print-area {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            margin: 0 !important;
            padding: 0 !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
          }
          .certificate-print-area canvas {
            max-width: 100% !important;
            max-height: 100% !important;
            box-shadow: none !important;
            border: none !important;
          }
        }
      `}</style>
    </div>
  );
}
