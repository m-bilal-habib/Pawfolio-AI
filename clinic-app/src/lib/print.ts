/** Opens the browser print dialog for the document, from a hidden frame so the app page is not printed. */
export function printHtml(html: string): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  frame.srcdoc = html;
  frame.onload = () => {
    const w = frame.contentWindow;
    if (!w) return frame.remove();
    w.addEventListener("afterprint", () => frame.remove());
    w.focus();
    w.print();
    // Some browsers never fire afterprint; clean up anyway.
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.appendChild(frame);
}
