"use client";

import React, { useMemo, useRef } from "react";
import { Download } from "lucide-react";
import { generateQrMatrix } from "@/lib/qr-code";

interface RunDevTicketCardProps {
  studentName: string;
  ticketId?: string;
  teamName: string;
  teamCode: string;
  qrPayload: string;
}

export function RunDevTicketCard({
  studentName,
  ticketId,
  teamName,
  teamCode,
  qrPayload,
}: RunDevTicketCardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const qrCells = useMemo(() => {
    const matrix = generateQrMatrix(qrPayload);
    const size = matrix.length;
    const cells: { x: number; y: number }[] = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (matrix[r][c]) cells.push({ x: c, y: r });
      }
    }
    return { size, cells };
  }, [qrPayload]);

  const qrBoxSize = 290;
  const qrOffsetX = 732;
  const qrOffsetY = 2015;
  const cellSize = qrBoxSize / qrCells.size;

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
      ctx.fillText(`${teamName.toUpperCase()} (${teamCode})`, 540, 1678);

      // 3. Draw Student's Name & Ticket ID
      ctx.fillStyle = "#111827";
      ctx.font = "bold 44px Georgia, serif";
      ctx.textAlign = "left";
      ctx.fillText(studentName.toUpperCase(), 36, 1850);
      if (ticketId) {
        ctx.fillStyle = "#4B5563";
        ctx.font = "bold 28px monospace";
        ctx.fillText(`ID: ${ticketId}`, 36, 1900);
      }

      // 4. Draw QR Code
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(qrOffsetX - 10, qrOffsetY - 10, qrBoxSize + 20, qrBoxSize + 20);
      ctx.fillStyle = "#111827";
      for (const cell of qrCells.cells) {
        ctx.fillRect(
          qrOffsetX + cell.x * cellSize,
          qrOffsetY + cell.y * cellSize,
          cellSize + 0.35,
          cellSize + 0.35
        );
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
          ref={svgRef}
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
            {`${teamName.toUpperCase()} (${teamCode})`}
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
          {ticketId && (
            <text
              x="36"
              y="1900"
              fill="#4B5563"
              fontFamily="monospace"
              fontSize="28"
              fontWeight="700"
            >
              {`ID: ${ticketId}`}
            </text>
          )}

          {/* QR Code inside bottom-right square */}
          <rect
            x={qrOffsetX - 10}
            y={qrOffsetY - 10}
            width={qrBoxSize + 20}
            height={qrBoxSize + 20}
            fill="#FFFFFF"
          />
          {qrCells.cells.map((cell, idx) => (
            <rect
              key={idx}
              x={qrOffsetX + cell.x * cellSize}
              y={qrOffsetY + cell.y * cellSize}
              width={cellSize + 0.35}
              height={cellSize + 0.35}
              fill="#111827"
            />
          ))}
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
