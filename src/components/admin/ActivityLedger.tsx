import { fmtDateTime } from "@/lib/format";
import type { ActivityEntry } from "./queries";

/** Activity entries as a ledger on wide screens and a list on narrow ones. Times are UTC. */
export function ActivityLedger({ entries }: { entries: ActivityEntry[] }) {
  const who = (e: ActivityEntry) => e.actor ?? "System";
  return (
    <>
      <ul className="m-0 list-none p-0 min-[760px]:hidden">
        {entries.map((e) => (
          <li key={e.id} className="border-t border-pewter py-2.5 first:border-t-0 first:pt-0">
            <p className="m-0 text-[14.5px] text-ink">{e.text}</p>
            <p className="m-0 text-[12.5px] text-ink-3">
              {who(e)} · <time dateTime={e.at}>{fmtDateTime(e.at, { year: true })}</time>
            </p>
          </li>
        ))}
      </ul>
      <table className="ledger max-[759px]:hidden">
        <thead>
          <tr>
            <th scope="col" className="w-[190px]">
              Time (UTC)
            </th>
            <th scope="col" className="w-[200px]">
              Who
            </th>
            <th scope="col">What</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id}>
              <td className="whitespace-nowrap">
                <time dateTime={e.at}>{fmtDateTime(e.at, { year: true })}</time>
              </td>
              <td className={e.actor ? undefined : "text-ink-3"}>{who(e)}</td>
              <td>{e.text}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
