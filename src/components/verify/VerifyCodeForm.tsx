import Form from "next/form";
import { ErrorText } from "@/components/hallmark/fields";

/**
 * Code entry that opens the public verification page. A plain GET form to /verify, so it works
 * without JavaScript; /verify normalises the code and redirects to /verify/<CODE>.
 */
export function VerifyCodeForm({ id = "certificate-code", defaultValue, error, hint }: { id?: string; defaultValue?: string; error?: string; hint?: string }) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <Form action="/verify" className="grid gap-1.5">
      <label htmlFor={id} className="label">
        Certificate code
      </label>
      <div className="flex flex-wrap gap-2.5">
        <input
          id={id}
          name="code"
          className="field mono min-w-0 flex-[1_1_220px] text-[16px]! tracking-[0.06em] uppercase"
          placeholder="NS-2026-1204-D60C"
          defaultValue={defaultValue}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="text"
          maxLength={40}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        <button type="submit" className="btn btn-plate flex-[0_0_auto] max-[480px]:flex-[1_1_100%]">
          Verify certificate
        </button>
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="m-0 text-[12.5px] text-ink-3">
          {hint}
        </p>
      )}
      <ErrorText id={`${id}-error`}>{error}</ErrorText>
    </Form>
  );
}
