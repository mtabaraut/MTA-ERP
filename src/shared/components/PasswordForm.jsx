import { useState } from "react";
import { authService } from "../services/authService.js";
import { Button, Field } from "./ui/index.jsx";
import { useToast } from "../context/ToastContext.jsx";
export function PasswordForm({ onDone }) {
  const [error, setError] = useState(""),
    { notify } = useToast();
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const el = e.currentTarget;
        const f = new FormData(el);
        try {
          await authService.changePassword(f.get("current"), f.get("next"));
          el.reset();
          setError("");
          notify("Demo password changed");
          onDone?.();
        } catch (ex) {
          setError(ex.message);
        }
      }}
    >
      <Field label="Current demo password">
        <input
          name="current"
          type="password"
          autoComplete="current-password"
          required
        />
      </Field>
      <Field label="New demo password">
        <input
          name="next"
          type="password"
          minLength="8"
          autoComplete="new-password"
          required
        />
      </Field>
      {error && <p className="error">{error}</p>}
      <Button kind="primary" type="submit">
        Change demo password
      </Button>
    </form>
  );
}
