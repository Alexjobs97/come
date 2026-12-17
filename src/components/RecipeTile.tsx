import { Link } from "react-router-dom";
import { Clock, Star } from "lucide-react";
import type { Recipe } from "../types";
import { courseStyle, onBlock, DIFFICULTY_DOTS, DIFFICULTY_LABEL } from "../theme";
import { totalTime } from "../lib/search";
import { fmtTime } from "./ui";

export function Dots({ n, className = "" }: { n: 1 | 2 | 3; className?: string }) {
  return (
    <span className={`inline-flex gap-[3px] ${className}`} aria-hidden>
      {[1, 2, 3].map((i) => <span key={i} className={`h-2 w-2 rounded-full ${i <= n ? "bg-current" : "bg-current opacity-25"}`} />)}
    </span>
  );
}

export function RecipeTile({ r, image, big }: { r: Recipe; image?: string; big?: boolean }) {
  const st = courseStyle(r.course, r.title);
  const Icon = st.icon;
  const t = totalTime(r);
  const fg = onBlock(st);
  return (
    <Link to={`/r/${r.id}`}
      className={`group relative flex flex-col overflow-hidden rounded-tile ${st.bg} ${fg} transition-transform active:scale-[.98] ${big ? "col-span-2 min-h-[220px] md:min-h-[260px]" : "min-h-[190px]"}`}>
      {image ? (
        <img src={image} alt="" loading="lazy" className={`w-full object-cover ${big ? "h-40 md:h-52" : "h-28"}`} />
      ) : (
        <Icon aria-hidden size={big ? 150 : 104} strokeWidth={1.5} className="absolute -bottom-5 -right-5 opacity-[.18]" />
      )}
      {r.favorite && <Star aria-label="Preferita" size={20} fill="currentColor" className="absolute right-3 top-3" />}
      <div className="relative mt-auto flex flex-1 flex-col justify-end gap-2.5 p-4">
        <h3 className={`font-display font-extrabold leading-[1.02] ${big ? "text-[30px] md:text-[38px]" : "text-[22px]"}`}>{r.title}</h3>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] font-bold opacity-80">
          {t ? <span className="inline-flex items-center gap-1"><Clock size={14} />{fmtTime(t)}</span> : null}
          <span className="inline-flex items-center gap-1.5"><Dots n={DIFFICULTY_DOTS[r.difficulty]} />{DIFFICULTY_LABEL[r.difficulty]}</span>
        </div>
      </div>
    </Link>
  );
}
