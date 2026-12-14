import { AlertDialog } from "@base-ui/react/alert-dialog";
import * as stylex from "@stylexjs/stylex";
import { ContactRoundIcon } from "lucide-react";
import { useCallback, useEffect, useState, type KeyboardEvent } from "react";

import type { KnownPerson } from "../shared/api.ts";
import { t, type PlainMessageKey } from "../shared/i18n/catalog.ts";
import type { PersonId } from "../shared/meetings.ts";
import { Button } from "./Button.tsx";
import { Card } from "./Card.tsx";
import { ConfirmDialog, DialogFrame } from "./ConfirmDialog.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { Input } from "./Input.tsx";
import { useLocale } from "./locale.tsx";
import { pageStyles } from "./pageStyles.ts";
import { rethrowUncaught } from "./rethrowUncaught.ts";
import { Row, Section, styles as settings } from "./settingsParts.tsx";
import { color, leading, space, text } from "./tokens.stylex.ts";
import { useAction } from "./useAction.ts";
import { useMeetings } from "./useMeetings.ts";
import { hubApi } from "./voice.ts";

const styles = stylex.create({
  list: { margin: 0, padding: 0, listStyle: "none" },
  editing: { display: "flex", flexGrow: 1, alignItems: "center", gap: space.sm, minWidth: 0 },
  description: { margin: 0, color: color.mutedForeground },
  consent: {
    display: "flex",
    alignItems: "flex-start",
    gap: space.sm,
    fontSize: text.sm,
    lineHeight: leading.sm,
    cursor: "pointer",
  },
  checkbox: { flexShrink: 0, width: 16, height: 16, margin: 2, accentColor: color.primary },
});

/** What a row says about the person's voice, and which voice action it offers. */
type Voice = "notRemembered" | "noSamples" | { samples: number };

const voiceOf = ({ voice }: KnownPerson): Voice => {
  if (!voice) return "notRemembered";
  return voice.samples === 0 ? "noSamples" : { samples: voice.samples };
};

const voiceKeys = {
  notRemembered: "people.voiceNotRemembered",
  noSamples: "people.voiceNoSamples",
} as const satisfies Record<Extract<Voice, string>, PlainMessageKey>;

const voiceText = (locale: string | undefined, voice: Voice) =>
  typeof voice === "string"
    ? t(locale, voiceKeys[voice])
    : t(locale, "people.voiceSamples", { count: voice.samples });

/** The two actions that only need a yes. Remembering a voice needs the person's consent too. */
const confirms = {
  forget: {
    title: "people.forgetTitle",
    description: "people.forgetDescription",
    confirm: "people.forgetConfirm",
    change: (id: PersonId) => hubApi().forgetPersonVoice(id),
  },
  delete: {
    title: "people.deleteTitle",
    description: "people.deleteDescription",
    confirm: "people.deleteConfirm",
    change: (id: PersonId) => hubApi().deletePerson(id),
  },
} as const;

type Asking = { kind: keyof typeof confirms | "remember"; person: KnownPerson; open: boolean };

type People = readonly KnownPerson[] | "reading" | "failed";

/** Read on mount and after every change, so the page always shows what main saved. */
function usePeople() {
  const [people, setPeople] = useState<People>("reading");
  const read = useCallback(() => {
    hubApi()
      .getPeople()
      .then(setPeople, () => setPeople("failed"));
  }, []);
  useEffect(read, [read]);
  return { people, read };
}

export function PeopleSettings({ onOpenMeetingSettings }: { onOpenMeetingSettings: () => void }) {
  const locale = useLocale();
  const meetings = useMeetings();
  const { people, read } = usePeople();
  const action = useAction();
  const [editing, setEditing] = useState<PersonId | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [agreed, setAgreed] = useState(false);

  const change = (work: () => Promise<void>) => {
    action.run(work, t(locale, "people.changeFailed")).then(read).catch(rethrowUncaught);
  };
  const ask = (kind: Asking["kind"], person: KnownPerson) => {
    setAgreed(false);
    setAsking({ kind, person, open: true });
  };
  const close = (open: boolean) => {
    if (asking) setAsking({ ...asking, open });
  };
  const confirm = asking && asking.kind !== "remember" ? confirms[asking.kind] : null;
  const rename = (id: PersonId, name: string) => {
    setEditing(null);
    change(() => hubApi().renamePerson(id, name.trim()));
  };

  return (
    <div {...stylex.props(settings.page)}>
      {meetings?.settings.recognizeVoices === false && (
        <Card>
          <Row
            title={t(locale, "people.recognizeOffTitle")}
            detail={t(locale, "people.recognizeOffDetail")}
            onReset={undefined}
          >
            <Button variant="secondary" onClick={onOpenMeetingSettings}>
              {t(locale, "people.meetingSettingsButton")}
            </Button>
          </Row>
        </Card>
      )}

      <Section label={t(locale, "people.section")}>
        {people === "failed" && (
          <p role="alert" {...stylex.props(pageStyles.error, settings.note)}>
            {t(locale, "people.readFailed")}{" "}
            <Button variant="text" onClick={read}>
              {t(locale, "people.retry")}
            </Button>
          </p>
        )}
        {Array.isArray(people) && people.length === 0 && (
          <EmptyState
            icon={<ContactRoundIcon size={16} />}
            title={t(locale, "people.emptyTitle")}
            description={t(locale, "people.emptyDescription")}
          />
        )}
        {Array.isArray(people) && people.length > 0 && (
          <Card>
            <ul {...stylex.props(styles.list)}>
              {people.map((person) => (
                <PersonRow
                  key={person.id}
                  person={person}
                  editing={editing === person.id}
                  onEdit={(on) => setEditing(on ? person.id : null)}
                  onRename={(name) => rename(person.id, name)}
                  onAsk={(kind) => ask(kind, person)}
                />
              ))}
            </ul>
          </Card>
        )}
        {action.error && (
          <p role="alert" {...stylex.props(pageStyles.error, settings.note)}>
            {action.error}
          </p>
        )}
      </Section>

      {asking && confirm && (
        <ConfirmDialog
          open={asking.open}
          onOpenChange={close}
          title={t(locale, confirm.title, { name: asking.person.name })}
          description={t(locale, confirm.description, { name: asking.person.name })}
          actions={[
            {
              label: t(locale, confirm.confirm),
              variant: "destructive",
              onClick: () => change(() => confirm.change(asking.person.id)),
            },
          ]}
        />
      )}
      {asking?.kind === "remember" && (
        <AlertDialog.Root open={asking.open} onOpenChange={close}>
          <DialogFrame
            title={t(locale, "people.rememberTitle", { name: asking.person.name })}
            actions={
              <Button
                disabled={!agreed}
                onClick={() => {
                  close(false);
                  change(() => hubApi().rememberPersonVoice(asking.person.id));
                }}
              >
                {t(locale, "people.rememberConfirm")}
              </Button>
            }
          >
            <p {...stylex.props(styles.description)}>
              {t(locale, "people.rememberDescription", { name: asking.person.name })}
            </p>
            <label {...stylex.props(styles.consent)}>
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
                {...stylex.props(styles.checkbox)}
              />
              {t(locale, "people.rememberConsent", { name: asking.person.name })}
            </label>
          </DialogFrame>
        </AlertDialog.Root>
      )}
    </div>
  );
}

function PersonRow({
  person,
  editing,
  onEdit,
  onRename,
  onAsk,
}: {
  person: KnownPerson;
  editing: boolean;
  onEdit: (on: boolean) => void;
  onRename: (name: string) => void;
  onAsk: (kind: Asking["kind"]) => void;
}) {
  const locale = useLocale();
  const voice = voiceOf(person);
  const [draft, setDraft] = useState(person.name);
  const blank = draft.trim() === "";
  const edit = () => {
    setDraft(person.name);
    onEdit(true);
  };
  const save = () => {
    if (!blank) onRename(draft);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      save();
    } else if (event.key === "Escape") {
      // Escape leaves the name as it was without closing Settings around it.
      event.stopPropagation();
      onEdit(false);
    }
  };

  if (editing) {
    return (
      <li {...stylex.props(settings.row)}>
        <div {...stylex.props(styles.editing)}>
          <Input
            autoFocus
            aria-label={t(locale, "people.nameLabel")}
            value={draft}
            invalid={blank}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        <div {...stylex.props(settings.actions)}>
          <Button variant="secondary" onClick={() => onEdit(false)}>
            {t(locale, "people.cancel")}
          </Button>
          <Button disabled={blank} onClick={save}>
            {t(locale, "people.save")}
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li {...stylex.props(settings.row)}>
      <div {...stylex.props(settings.rowText)}>
        <span {...stylex.props(settings.rowTitle)}>{person.name}</span>
        <p {...stylex.props(settings.rowDetail)}>{voiceText(locale, voice)}</p>
      </div>
      <div {...stylex.props(settings.actions)}>
        <Button variant="secondary" onClick={edit}>
          {t(locale, "people.rename")}
        </Button>
        {voice === "notRemembered" ? (
          <Button variant="secondary" onClick={() => onAsk("remember")}>
            {t(locale, "people.rememberButton")}
          </Button>
        ) : (
          <Button variant="secondary" onClick={() => onAsk("forget")}>
            {t(locale, "people.forgetButton")}
          </Button>
        )}
        <Button variant="ghostDestructive" onClick={() => onAsk("delete")}>
          {t(locale, "people.deleteButton")}
        </Button>
      </div>
    </li>
  );
}
