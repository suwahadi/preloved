"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

type ProfileInput = { name: string; username: string | null; phone: string | null; bio: string | null };

export function ProfileForm({ initial }: { initial: ProfileInput }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [username, setUsername] = useState(initial.username ?? "");
  const [phone, setPhone] = useState(initial.phone ?? "");
  const [bio, setBio] = useState(initial.bio ?? "");
  const [done, setDone] = useState(false);
  const save = useAction(async () =>
    unwrap(
      api.users.me.$patch({
        json: {
          name,
          username: username.trim() ? username.trim().toLowerCase() : null,
          phone: phone.trim() ? phone.trim() : null,
          bio: bio.trim() ? bio : null,
        },
      }),
    ),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDone(false);
    if (await save.run()) {
      setDone(true);
      router.refresh();
    }
  }

  const errors = save.fieldErrors;
  const known = ["name", "username", "phone", "bio"];
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {done ? <Alert variant="success">{copy.profile.saved}</Alert> : null}
      {save.error && !known.some((field) => errors[field]) ? (
        <Alert variant="error">{save.error}</Alert>
      ) : null}
      <FormField
        id="name"
        label={copy.profile.name}
        autoComplete="name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={errors.name}
      />
      <FormField
        id="username"
        label={copy.profile.username}
        autoComplete="username"
        hint={copy.profile.usernameHint}
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        error={errors.username}
      />
      <FormField
        id="phone"
        label={copy.profile.phone}
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        hint={copy.profile.phoneHint}
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        error={errors.phone}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="bio">{copy.profile.bio}</Label>
        <textarea
          id="bio"
          rows={4}
          maxLength={500}
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          aria-invalid={errors.bio ? true : undefined}
          aria-describedby={errors.bio ? "bio-error" : undefined}
          className="rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        {errors.bio ? (
          <p id="bio-error" className="text-sm text-destructive">
            {errors.bio}
          </p>
        ) : null}
      </div>
      <div>
        <Button type="submit" disabled={save.pending}>
          {save.pending ? copy.common.saving : copy.common.save}
        </Button>
      </div>
    </form>
  );
}
