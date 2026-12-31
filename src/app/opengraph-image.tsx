import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "Arman Financial Branch Expense Portal: Petty Cash and Rent approvals from branch to Head Office";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Branded link preview (WhatsApp, LinkedIn, X, Slack). Rendered once at build time. */
export default async function Image() {
  const [display, body, bodyBold, logo] = await Promise.all([
    readFile(join(process.cwd(), "src/app/_og/Archivo-ExtraBold.ttf")),
    readFile(join(process.cwd(), "src/app/_og/InstrumentSans-Medium.ttf")),
    readFile(join(process.cwd(), "src/app/_og/InstrumentSans-Bold.ttf")),
    readFile(join(process.cwd(), "public/brand/arman-logo.png")),
  ]);
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

  const steps = ["Branch", "Area Manager", "Head Office"];
  const pills = ["Petty Cash", "Rent", "Bills & receipts", "Monthly reports"];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          fontFamily: "Instrument Sans",
          color: "#fff",
          background: "linear-gradient(135deg, #2b1714 0%, #3a0f0b 50%, #5c0a07 100%)",
          overflow: "hidden",
        }}
      >
        {/* warm red glow */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: 1200,
            height: 630,
            background: "radial-gradient(circle at 8% 0%, rgba(226,32,4,0.5) 0%, rgba(226,32,4,0.18) 35%, rgba(226,32,4,0) 62%)",
            display: "flex",
          }}
        />
        {/* speed lines, echoing the Arman emblem */}
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              right: 70 + i * 18,
              top: 120 + i * 34,
              width: 260 - i * 34,
              height: 6,
              borderRadius: 6,
              background: "rgba(255,255,255,0.10)",
              display: "flex",
            }}
          />
        ))}
        {/* left brand bar */}
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 14, background: "linear-gradient(180deg, #e22004, #c80000, #860505)", display: "flex" }} />

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px 56px 86px", width: "100%" }}>
          {/* logo plate */}
          <div style={{ display: "flex" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                background: "#fff",
                borderRadius: 22,
                padding: "22px 30px",
                boxShadow: "0 20px 50px rgba(0,0,0,0.35)",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoSrc} width={477} height={48} alt="" />
            </div>
          </div>

          {/* headline */}
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontFamily: "Archivo", fontSize: 76, lineHeight: 1.02, letterSpacing: -1.5 }}>Branch Expense Portal</div>
            <div style={{ display: "flex", marginTop: 18, fontSize: 30, color: "rgba(255,255,255,0.78)", maxWidth: 880 }}>
              Monthly Petty Cash and Rent claims, approved in two steps and tracked to payment.
            </div>

            {/* approval flow */}
            <div style={{ display: "flex", alignItems: "center", marginTop: 34 }}>
              {steps.map((s, i) => (
                <div key={s} style={{ display: "flex", alignItems: "center" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "12px 22px",
                      borderRadius: 9999,
                      fontFamily: "Instrument Sans Bold",
                      fontSize: 24,
                      background: i === steps.length - 1 ? "#ffffff" : "rgba(255,255,255,0.12)",
                      color: i === steps.length - 1 ? "#a30000" : "#fff",
                      border: "2px solid rgba(255,255,255,0.22)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        width: 30,
                        height: 30,
                        borderRadius: 9999,
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 17,
                        background: i === steps.length - 1 ? "#c80000" : "rgba(255,255,255,0.9)",
                        color: i === steps.length - 1 ? "#fff" : "#860505",
                      }}
                    >
                      {i === steps.length - 1 ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      ) : (
                        String(i + 1)
                      )}
                    </div>
                    {s}
                  </div>
                  {i < steps.length - 1 ? (
                    <svg width="58" height="20" viewBox="0 0 58 20" style={{ margin: "0 10px" }}>
                      <path d="M2 10h48" stroke="rgba(255,255,255,0.5)" strokeWidth="3" strokeLinecap="round" />
                      <path d="M44 3l9 7-9 7" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          {/* footer */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: 10 }}>
              {pills.map((p) => (
                <div
                  key={p}
                  style={{ display: "flex", padding: "7px 16px", borderRadius: 9999, fontSize: 19, color: "rgba(255,255,255,0.8)", border: "1.5px solid rgba(255,255,255,0.2)" }}
                >
                  {p}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", fontSize: 19, color: "rgba(255,255,255,0.6)" }}>
              by&nbsp;<span style={{ fontFamily: "Instrument Sans Bold", color: "#fff" }}>Worklancio</span>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Archivo", data: display, weight: 800, style: "normal" },
        { name: "Instrument Sans", data: body, weight: 500, style: "normal" },
        { name: "Instrument Sans Bold", data: bodyBold, weight: 700, style: "normal" },
      ],
    },
  );
}
