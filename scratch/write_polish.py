new_polish = """/* ==========================================================================
   AGENTIC OS — PRECISION OBSIDIAN WORKSTATION DESIGN SYSTEM
   Inspired by Dieter Rams, Linear, Teenage Engineering & High-Precision UI
   ========================================================================== */

:root {
  --focus-ring: #e6b84a;
  --bg-void: #060809;
  --bg-surface: #0c0e12;
  --bg-surface-elevated: #13171c;
  --border-subtle: rgba(255, 255, 255, 0.07);
  --border-highlight: rgba(255, 255, 255, 0.14);
  --gold-accent: #e6b84a;
  --gold-glow: rgba(230, 184, 74, 0.2);
  --emerald-accent: #10b981;
  --cyan-accent: #38bdf8;
  --rose-accent: #f43f5e;
}

/* Master canvas */
html, body {
  background-color: #060809 !important;
  background-image:
    radial-gradient(1400px 600px at 50% -120px, rgba(230, 184, 74, 0.035), transparent 70%),
    radial-gradient(1000px 600px at 90% 100%, rgba(56, 189, 248, 0.02), transparent 70%) !important;
  color: #d1d5db !important;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
  -webkit-font-smoothing: antialiased !important;
  -moz-osx-font-smoothing: grayscale !important;
  letter-spacing: -0.012em;
}

main {
  width: 100%;
  min-width: 0;
}

/* Accessibility & Focus states */
button, a, input, select, textarea {
  -webkit-tap-highlight-color: transparent;
}
:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 3px;
}
button:disabled {
  cursor: wait;
  opacity: 0.5;
}

/* --------------------------------------------------------------------------
   SURFACES & CARDS: Machined Obsidian Glass
   -------------------------------------------------------------------------- */
.card {
  background: linear-gradient(180deg, rgba(16, 20, 24, 0.78) 0%, rgba(10, 13, 16, 0.88) 100%) !important;
  backdrop-filter: blur(20px) !important;
  -webkit-backdrop-filter: blur(20px) !important;
  border: 1px solid rgba(255, 255, 255, 0.07) !important;
  border-radius: 14px !important;
  box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.06) !important;
  transition: border-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s cubic-bezier(0.16, 1, 0.3, 1), transform 0.2s cubic-bezier(0.16, 1, 0.3, 1) !important;
}

.card:hover {
  border-color: rgba(255, 255, 255, 0.12) !important;
}

/* Modernized Telemetry Statcards (replaces muddy saturated gradients) */
.statcard {
  background: linear-gradient(180deg, rgba(17, 22, 27, 0.85) 0%, rgba(11, 14, 18, 0.95) 100%) !important;
  backdrop-filter: blur(20px) !important;
  -webkit-backdrop-filter: blur(20px) !important;
  border: 1px solid rgba(255, 255, 255, 0.08) !important;
  border-radius: 14px !important;
  padding: 1.15rem 1.25rem !important;
  box-shadow: 0 8px 24px -4px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
  position: relative !important;
  overflow: hidden !important;
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s ease !important;
}

.statcard:hover {
  transform: translateY(-2px) !important;
  border-color: rgba(255, 255, 255, 0.15) !important;
}

/* Subtle specular top line */
.statcard::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent 5%, rgba(255, 255, 255, 0.15) 50%, transparent 95%);
  pointer-events: none;
}

/* --------------------------------------------------------------------------
   TOPBAR & STICKY SUB-BARS: Silky Frosted Glass Dock
   -------------------------------------------------------------------------- */
header#topbar,
header.sticky,
header[class*="sticky"] {
  background: rgba(8, 10, 12, 0.9) !important;
  backdrop-filter: blur(24px) saturate(180%) !important;
  -webkit-backdrop-filter: blur(24px) saturate(180%) !important;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07) !important;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.6) !important;
}

#designHeaderBar,
.tab-sticky-header {
  position: -webkit-sticky !important;
  position: sticky !important;
  top: 53px !important;
  z-index: 25 !important;
  background: rgba(8, 10, 12, 0.92) !important;
  backdrop-filter: blur(24px) saturate(180%) !important;
  -webkit-backdrop-filter: blur(24px) saturate(180%) !important;
  padding-top: 0.85rem !important;
  padding-bottom: 0.85rem !important;
  margin-top: -0.5rem !important;
  margin-bottom: 1.25rem !important;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07) !important;
  box-shadow: 0 8px 30px -4px rgba(0, 0, 0, 0.7) !important;
}

/* --------------------------------------------------------------------------
   SIDEBAR NAVIGATION: Tactile Aerospace Console
   -------------------------------------------------------------------------- */
#sidebar {
  background: linear-gradient(180deg, #090c0f 0%, #06080a 100%) !important;
  border-right: 1px solid rgba(255, 255, 255, 0.06) !important;
}

@media (min-width: 1024px) {
  #sidebar {
    position: -webkit-sticky !important;
    position: sticky !important;
    top: 0 !important;
    height: 100vh !important;
    max-height: 100vh !important;
    overflow-y: auto !important;
    overflow-x: hidden !important;
    align-self: flex-start !important;
    flex-shrink: 0 !important;
    z-index: 30 !important;
    scrollbar-width: thin;
    scrollbar-color: #26302f transparent;
  }
  #wInspectorPanel {
    position: -webkit-sticky !important;
    position: sticky !important;
    top: 68px !important;
    align-self: flex-start !important;
    height: calc(100vh - 84px) !important;
    max-height: calc(100vh - 84px) !important;
    overflow: hidden !important;
    z-index: 20;
  }
}

.navbtn {
  display: flex !important;
  align-items: center !important;
  gap: 0.65rem !important;
  width: 100% !important;
  min-height: 38px !important;
  padding: 0.55rem 0.85rem !important;
  border-radius: 9px !important;
  font-size: 0.82rem !important;
  font-weight: 500 !important;
  color: #94a3b8 !important;
  border: 1px solid transparent !important;
  transition: all 0.16s cubic-bezier(0.16, 1, 0.3, 1) !important;
  cursor: pointer !important;
}

.navbtn:hover {
  background: rgba(255, 255, 255, 0.04) !important;
  color: #f8fafc !important;
  transform: translateX(2px) !important;
}

.navbtn.active {
  background: linear-gradient(90deg, rgba(230, 184, 74, 0.12) 0%, rgba(230, 184, 74, 0.02) 100%) !important;
  border-color: rgba(230, 184, 74, 0.28) !important;
  color: #fef08a !important;
  font-weight: 600 !important;
  box-shadow: inset 3px 0 0 #e6b84a, 0 2px 12px rgba(0, 0, 0, 0.3) !important;
}

/* --------------------------------------------------------------------------
   TACTILE MICRO-BUTTONS & CONTROLS (.pillbtn, .goldbtn)
   -------------------------------------------------------------------------- */
.pillbtn {
  min-height: 30px !important;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0.015) 100%) !important;
  border: 1px solid rgba(255, 255, 255, 0.09) !important;
  color: #94a3b8 !important;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  letter-spacing: 0.015em !important;
  padding: 0.4rem 0.75rem !important;
  border-radius: 8px !important;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.06) !important;
  transition: all 0.15s cubic-bezier(0.16, 1, 0.3, 1) !important;
  cursor: pointer !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 0.4rem !important;
}

.pillbtn:hover {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0.03) 100%) !important;
  border-color: rgba(255, 255, 255, 0.2) !important;
  color: #ffffff !important;
  transform: translateY(-1px) !important;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.1) !important;
}

.pillbtn:active {
  transform: translateY(1px) !important;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.6) !important;
}

.pillbtn.on {
  background: linear-gradient(180deg, rgba(230, 184, 74, 0.2) 0%, rgba(230, 184, 74, 0.06) 100%) !important;
  border-color: rgba(230, 184, 74, 0.55) !important;
  color: #fde047 !important;
  font-weight: 600 !important;
  box-shadow: 0 0 16px rgba(230, 184, 74, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.15) !important;
}

/* Brushed Gold Precision CTA */
.goldbtn {
  background: linear-gradient(180deg, #d9a426 0%, #b88616 100%) !important;
  border: 1px solid rgba(255, 255, 255, 0.25) !important;
  color: #0b0903 !important;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
  font-weight: 700 !important;
  letter-spacing: 0.03em !important;
  box-shadow: 0 4px 18px rgba(217, 164, 38, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.45) !important;
  transition: all 0.15s cubic-bezier(0.16, 1, 0.3, 1) !important;
}

.goldbtn:hover {
  background: linear-gradient(180deg, #e6b84a 0%, #cb971c 100%) !important;
  box-shadow: 0 6px 26px rgba(217, 164, 38, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.55) !important;
  transform: translateY(-1px) !important;
  color: #000000 !important;
}

.goldbtn:active {
  transform: translateY(1px) !important;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.4) !important;
}

/* Segmented Buttons */
.segmented-btn {
  padding: 0.35rem 0.85rem !important;
  font-size: 0.78rem !important;
  font-weight: 500 !important;
  border-radius: 7px !important;
  color: #94a3b8 !important;
  transition: all 0.15s cubic-bezier(0.16, 1, 0.3, 1) !important;
  cursor: pointer !important;
}

.segmented-btn:hover {
  color: #ffffff !important;
}

.segmented-btn.active {
  background: rgba(255, 255, 255, 0.1) !important;
  color: #ffffff !important;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.1) !important;
}

/* --------------------------------------------------------------------------
   INPUT FIELDS & SELECT CONTROLS
   -------------------------------------------------------------------------- */
input[type="text"],
input[type="search"],
textarea,
select {
  background-color: rgba(9, 12, 14, 0.85) !important;
  border: 1px solid rgba(255, 255, 255, 0.08) !important;
  border-radius: 9px !important;
  color: #f8fafc !important;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.5) !important;
  transition: all 0.15s ease !important;
}

input[type="text"]:focus,
input[type="search"]:focus,
textarea:focus,
select:focus {
  border-color: rgba(230, 184, 74, 0.6) !important;
  box-shadow: 0 0 0 3px rgba(230, 184, 74, 0.14), inset 0 1px 3px rgba(0, 0, 0, 0.5) !important;
  outline: none !important;
}

/* --------------------------------------------------------------------------
   CHAT INTERFACE: Cinematic Darkroom Studio
   -------------------------------------------------------------------------- */
.archbg {
  background:
    radial-gradient(900px 450px at 50% 100%, rgba(230, 184, 74, 0.04), transparent 70%),
    linear-gradient(180deg, #0b0e11 0%, #07090b 100%) !important;
  border-radius: 12px;
}

.userbubble {
  background: linear-gradient(135deg, #1b2126 0%, #12161a 100%) !important;
  border: 1px solid rgba(230, 184, 74, 0.3) !important;
  color: #f1f5f9 !important;
  border-radius: 14px 14px 4px 14px !important;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.45) !important;
}

.assistantcard {
  background: rgba(14, 18, 22, 0.8) !important;
  backdrop-filter: blur(16px) !important;
  border: 1px solid rgba(255, 255, 255, 0.07) !important;
  border-radius: 14px !important;
  box-shadow: 0 4px 24px -2px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.05) !important;
}

.assistantcard pre {
  overflow-x: auto;
  padding: 14px;
  border: 1px solid rgba(255, 255, 255, 0.09) !important;
  border-radius: 10px;
  background: #06080a !important;
  margin: 10px 0;
  box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.6) !important;
}
.assistantcard code {
  font-family: 'JetBrains Mono', monospace;
  color: #e9ce88;
}
.assistantcard p { margin: .5em 0; }
.assistantcard a { color: #7dd3fc; text-decoration: underline; }

/* --------------------------------------------------------------------------
   TERMINAL DISPLAY CONTAINER
   -------------------------------------------------------------------------- */
#termBoxLocal, #termBoxVps {
  background: #080a0c !important;
  border-radius: 0 0 12px 12px;
}

/* --------------------------------------------------------------------------
   CUSTOM SCROLLBAR
   -------------------------------------------------------------------------- */
::-webkit-scrollbar {
  width: 6px !important;
  height: 6px !important;
}
::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.12) !important;
  border-radius: 8px !important;
}
::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.22) !important;
}
::-webkit-scrollbar-track {
  background: transparent !important;
}

/* Layout helpers */
#wWorkspaceContainer > :last-child { min-width: 0; }
.inspector-collapsed { display: none !important; }
#wPreviewIframe { color-scheme: normal; }
#wDeviceFrame { max-width: 100%; }
#wMainTabs { overflow-x: auto; max-width: 100%; }
#wWorkspaceContainer > :first-child > :first-child { flex-wrap: wrap; gap: 8px; }
#wWorkspaceContainer > :first-child > :first-child button { white-space: nowrap; }
#view-design .inspiration-card { box-shadow: 0 10px 30px #0004; }
#dProgressCircle { transition: stroke-dashoffset .25s linear; }
#dCustomModelMenu { max-height: min(420px, 60vh); overflow: auto; }
#toast { max-width: calc(100vw - 32px); overflow-wrap: anywhere; }
.scrollbar-none { scrollbar-width: none !important; -ms-overflow-style: none !important; }
.scrollbar-none::-webkit-scrollbar { display: none !important; }

/* --------------------------------------------------------------------------
   MOBILE RESPONSIVENESS
   -------------------------------------------------------------------------- */
@media(max-width: 767px) {
  html, body {
    overflow-x: hidden !important;
    width: 100% !important;
    max-width: 100vw !important;
  }
  .view {
    width: 100% !important;
    max-width: 100% !important;
    overflow-x: clip !important;
  }
  #designHeaderBar {
    max-width: 100% !important;
    overflow-x: hidden !important;
  }
  #designMainTabs {
    overflow-x: auto !important;
    max-width: 100% !important;
    white-space: nowrap !important;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none !important;
  }
  #designMainTabs::-webkit-scrollbar {
    display: none !important;
  }
  #view-design > div { min-width: 0; max-width: 100%; }
  #dCustomModelPicker { min-width: 0; max-width: 100%; }
  #dCustomModelTrigger { max-width: 100%; }
  #dCustomModelLabel { max-width: 120px; }
  #dCustomModelBadge { max-width: 110px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #dCustomModelMenu {
    max-width: calc(100vw - 32px) !important;
    width: min(440px, calc(100vw - 32px)) !important;
    left: 0 !important;
    right: auto !important;
  }
  #skillRunner {
    max-width: 200px !important;
    min-width: 0 !important;
  }
  #modelDrop {
    max-width: calc(100vw - 32px) !important;
    width: min(320px, calc(100vw - 32px)) !important;
    left: 0 !important;
  }
  #wWorkspaceContainer { gap: 12px; }
  #wWorkspaceContainer > * { width: 100% !important; }
  #wCanvasStage {
    height: auto !important;
    min-height: 520px !important;
    max-height: 640px !important;
  }
  #wInspectorPanel {
    height: auto !important;
    min-height: 480px !important;
  }
  #wDeviceFrame {
    max-width: 100% !important;
    box-sizing: border-box !important;
  }
  .device-mobile {
    max-width: 100% !important;
    width: 100% !important;
    height: auto !important;
    min-height: 460px !important;
    max-height: 560px !important;
    border-width: 4px !important;
    border-radius: 20px !important;
  }
  .device-tablet {
    max-width: 100% !important;
    width: 100% !important;
    height: auto !important;
    min-height: 460px !important;
    max-height: 560px !important;
    border-width: 4px !important;
    border-radius: 16px !important;
  }
  .device-desktop {
    max-width: 100% !important;
    width: 100% !important;
    height: auto !important;
    min-height: 460px !important;
    max-height: 560px !important;
    border-width: 2px !important;
  }
  #dAttachmentSection { flex-wrap: wrap; }
  #view-design, #view-websites { overflow-x: hidden; }
  #view-brain .card:has(#brainIframe),
  #view-brain .card[style*="680px"] {
    height: 460px !important;
  }
  #termBoxLocal, #termBoxVps {
    height: 380px !important;
  }
  .statcard {
    min-width: 0 !important;
  }
  #wfGrid, #skillsGrid, #dLibGrid {
    grid-template-columns: minmax(0, 1fr) !important;
  }
  #wfGrid > *, #skillsGrid > *, #dLibGrid > *, #cronJobs > * {
    min-width: 0 !important;
    max-width: 100% !important;
  }
  #modelDrop, #dCustomModelDropdown {
    max-width: calc(100vw - 32px) !important;
    left: 0 !important;
  }
}

@media(prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
"""

with open('public/polish.css', 'w', encoding='utf-8') as f:
    f.write(new_polish)

print("Updated polish.css successfully!")

