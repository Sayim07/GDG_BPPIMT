"use client";

import React, { useMemo } from "react";
import { Download } from "lucide-react";
import { generateQrMatrix } from "@/lib/qr-code";

interface RunDevTicketCardProps {
  studentName: string;
  ticketId: string;
  teamName: string;
  teamCode: string;
}

const QR_BOX = { x: 722, y: 2005, size: 310 };
const QR_QUIET_ZONE_MODULES = 4;

export function RunDevTicketCard({
  studentName,
  ticketId,
  teamName,
  teamCode,
}: RunDevTicketCardProps) {
  const teamLabel = `${teamName.toUpperCase()} | TEAM ID: ${teamCode}`;
  const ticketLabel = `TICKET ID: ${ticketId}`;
  const { cells, moduleSize } = useMemo(() => {
    const matrix = generateQrMatrix(ticketId);
    const moduleSize = Math.floor(QR_BOX.size / (matrix.length + 2 * QR_QUIET_ZONE_MODULES));
    const inset = Math.floor((QR_BOX.size - matrix.length * moduleSize) / 2);
    const cells: { x: number; y: number }[] = [];
    for (let r = 0; r < matrix.length; r += 1) {
      for (let c = 0; c < matrix.length; c += 1) {
        if (matrix[r][c]) {
          cells.push({ x: QR_BOX.x + inset + c * moduleSize, y: QR_BOX.y + inset + r * moduleSize });
        }
      }
    }
    return { cells, moduleSize };
  }, [ticketId]);

  const handleDownloadPng = () => {
    const baseImg = new Image();
    baseImg.crossOrigin = "anonymous";
    baseImg.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 2340;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // 1. Draw base ticket SVG
      ctx.drawImage(baseImg, 0, 0, 1080, 2340);

      // 2. Draw Team Name bar
      ctx.fillStyle = "#4285F4";
      ctx.fillRect(24, 1622, 1032, 82);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 40px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText(teamLabel, 540, 1678);

      // 3. Draw Student's Name & Ticket ID
      ctx.fillStyle = "#111827";
      ctx.font = "bold 44px Georgia, serif";
      ctx.textAlign = "left";
      ctx.fillText(studentName.toUpperCase(), 36, 1850);
      ctx.fillStyle = "#4B5563";
      ctx.font = "bold 28px monospace";
      ctx.fillText(ticketLabel, 36, 1900);

      // 4. Draw QR Code
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(QR_BOX.x, QR_BOX.y, QR_BOX.size, QR_BOX.size);
      ctx.fillStyle = "#000000";
      for (const { x, y } of cells) {
        ctx.fillRect(x, y, moduleSize, moduleSize);
      }

      const pngUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = `GDG-RunDev-${teamCode}-${studentName.replace(/\s+/g, "_")}.png`;
      a.click();
    };
    baseImg.src = "/tickets/rundev-ticket-base.svg";
  };

  return (
    <div className="space-y-3 flex flex-col items-center">
      <div className="w-full max-w-[340px] rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-700 shadow-md bg-[#DCE4F2]">
        <svg
          viewBox="0 0 1080 2340"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-auto block"
        >
          <image
            href="/tickets/rundev-ticket-base.svg"
            x="0"
            y="0"
            width="1080"
            height="2340"
          />

          {/* Replace TEAM NAME bar */}
          <rect x="24" y="1622" width="1032" height="82" fill="#4285F4" />
          <text
            x="540"
            y="1678"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Georgia, serif"
            fontSize="40"
            fontWeight="700"
          >
            {teamLabel}
          </text>

          {/* Student's Name & Ticket ID */}
          <text
            x="36"
            y="1850"
            fill="#111827"
            fontFamily="Georgia, serif"
            fontSize="44"
            fontWeight="700"
          >
            {studentName.toUpperCase()}
          </text>
          <text
            x="36"
            y="1900"
            fill="#4B5563"
            fontFamily="monospace"
            fontSize="28"
            fontWeight="700"
          >
            {ticketLabel}
          </text>

          <g shapeRendering="crispEdges" role="img" aria-label="Personal check-in QR code">
            <rect
              x={QR_BOX.x}
              y={QR_BOX.y}
              width={QR_BOX.size}
              height={QR_BOX.size}
              fill="#FFFFFF"
            />
            {cells.map(({ x, y }) => (
              <rect key={`${x}-${y}`} x={x} y={y} width={moduleSize} height={moduleSize} fill="#000000" />
            ))}
          </g>
        </svg>
      </div>

      <button
        type="button"
        onClick={handleDownloadPng}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] text-white text-xs font-medium transition-colors cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Download Ticket</span>
      </button>
    </div>
  );
}
