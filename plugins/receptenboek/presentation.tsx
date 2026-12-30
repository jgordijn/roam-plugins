import type { Recipe } from "./contract.ts";
import s from "./book.module.css";

export function Meta({
  item,
}: {
  item: Pick<Recipe, "minuten" | "gemiddeldeSterren" | "keerGekookt">;
}) {
  return (
    <span className={s.meta}>
      {item.minuten != null && <span>{item.minuten} min</span>}
      {item.gemiddeldeSterren != null && (
        <span>
          <b>★</b> {item.gemiddeldeSterren.toLocaleString("nl", { maximumFractionDigits: 1 })}
        </span>
      )}
      <span>{item.keerGekookt ? `${item.keerGekookt}× gekookt` : "Nog niet gekookt"}</span>
    </span>
  );
}

// A sprig of basil and two tomatoes, drawn here rather than loading remote art.
export function Illustration() {
  return (
    <svg className={s.art} viewBox="0 0 280 165" aria-hidden="true" fill="none">
      <ellipse cx="140" cy="137" rx="115" ry="14" fill="#be8748" opacity=".15" />
      <g fill="#61814f">
        <path d="M169 93Q120 28 184 7Q205 54 169 93" />
        <path d="M174 91Q205 14 266 38Q248 100 174 91" />
        <path d="M194 99Q252 76 274 115Q212 144 194 99" />
      </g>
      <g stroke="#e1e3aa" strokeWidth="2.3" strokeLinecap="round">
        <path d="M168 92Q167 50 180 22M174 91Q205 62 249 46M204 102L254 112M211 64L217 48M211 64L234 68M170 58L160 40M170 58L183 44" />
      </g>
      <path
        d="M81 43C36 27 3 84 39 121C58 144 118 151 139 116C163 69 132 28 81 43"
        fill="#ce5035"
      />
      <path d="M32 98C61 143 128 116 135 67C156 106 124 148 72 135Q41 129 32 98" fill="#ac3827" />
      <path d="M42 81Q46 61 62 60" stroke="#ffb582" strokeWidth="7" strokeLinecap="round" />
      <path
        d="M75 41L52 31L82 35Q82 22 70 14L77 10Q89 26 88 34L116 23L95 42L120 52L91 49L84 66L79 48L56 52Z"
        fill="#436239"
      />
      <path
        d="M163 71C129 54 99 100 123 135C144 166 209 154 217 118C225 92 198 61 163 71"
        fill="#eb7346"
      />
      <path d="M124 129Q183 159 213 98C228 151 148 175 124 129" fill="#c14429" />
      <path d="M130 105Q131 94 144 89" stroke="#ffd29a" strokeWidth="6" strokeLinecap="round" />
      <path
        d="M163 73L138 62L159 64L153 47L169 67L191 55L178 72L196 83L172 78L161 95Z"
        fill="#375c36"
      />
      <path d="M25 42Q-3 32 5 10Q28 10 25 42M53 146Q26 129 8 149Q27 165 53 146" fill="#819658" />
    </svg>
  );
}
