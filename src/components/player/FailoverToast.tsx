import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";

/** Top-right toast shown when the player auto-switches off a stuck server, cinelite-style. */
export function FailoverToast({ from, to }: { from: string; to: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.96 }}
      transition={{ duration: 0.2 }}
      className="flex items-center gap-2 rounded-full border border-white/10 bg-black/80 px-3.5 py-2 text-[12px] text-white/85 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md"
    >
      <Loader2 size={13} className="shrink-0 animate-spin text-[#e8a020]" />
      <span>
        <span className="font-semibold text-white">{from}</span> has no stream. Trying{" "}
        <span className="font-semibold text-white">{to}</span>…
      </span>
    </motion.div>
  );
}
