import Link from "next/link";
import { CATEGORY_LABEL, GRADE_LABEL } from "@/engine/labels";
import { GRADE_ORDER, type DeviceCategory, type GradeKey } from "@/engine/types";

/** Plain GET form: filters work without JavaScript and every result has a shareable address. */
export function FilterBar({ q, category, grade }: { q: string; category?: DeviceCategory; grade?: GradeKey }) {
  const active = Boolean(q || category || grade);
  return (
    <form
      role="search"
      aria-label="Filter devices"
      action="/devices"
      method="get"
      className="well grid items-end gap-3.5 py-4 min-[760px]:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
    >
      <div>
        <label className="label" htmlFor="filter-q">
          Search
        </label>
        <input id="filter-q" name="q" type="search" className="field h-10" placeholder="Name, maker or processor" defaultValue={q} maxLength={100} />
      </div>
      <div>
        <label className="label" htmlFor="filter-category">
          Form factor
        </label>
        <select id="filter-category" name="category" className="field h-10" defaultValue={category ?? ""}>
          <option value="">All form factors</option>
          {(Object.keys(CATEGORY_LABEL) as DeviceCategory[]).map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="filter-grade">
          Grade
        </label>
        <select id="filter-grade" name="grade" className="field h-10" defaultValue={grade ?? ""}>
          <option value="">Any awarded grade</option>
          {GRADE_ORDER.map((g) => (
            <option key={g} value={g}>
              {GRADE_LABEL[g]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex gap-2.5">
        <button type="submit" className="btn btn-plate flex-1 min-[760px]:flex-none">
          Show devices
        </button>
        {active && (
          <Link href="/devices" className="btn btn-line flex-1 min-[760px]:flex-none">
            Clear filters
          </Link>
        )}
      </div>
    </form>
  );
}
