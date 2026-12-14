import * as stylex from "@stylexjs/stylex";
import { CircleAlertIcon, CircleUserRoundIcon, Trash2Icon, UserRoundXIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { ACCOUNT_NAME_MAX_LENGTH, type AccountName, type AccountState } from "../shared/api.ts";
import { t } from "../shared/i18n/catalog.ts";
import { useSignOutConfirm } from "./account/SignOutConfirm.tsx";
import { accountName, accountRow } from "./accountView.ts";
import { Avatar, AvatarSpinner } from "./Avatar.tsx";
import { Button } from "./Button.tsx";
import { Card } from "./Card.tsx";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import { EmptyState } from "./EmptyState.tsx";
import { HiddenEmail } from "./HiddenEmail.tsx";
import { GoogleIcon } from "./Icons.tsx";
import { Input } from "./Input.tsx";
import { useLocale } from "./locale.tsx";
import { pageStyles } from "./pageStyles.ts";
import { useHoldNavigation } from "./navigationHold.ts";
import { Section, styles as settings } from "./settingsParts.tsx";
import { color, leading, radius, space, text } from "./tokens.stylex.ts";
import { useAction } from "./useAction.ts";
import { hubApi } from "./voice.ts";

const markSize = 40;

// Adapted sign-in card (MIT, see THIRD_PARTY_NOTICES.md): a 40px mark beside a name and a muted
// status line with one action on the right, a tinted strip for the pasted code, and a red-tinted
// card for an error.
const styles = stylex.create({
  mark: {
    display: "flex",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    width: markSize,
    height: markSize,
    borderRadius: radius.round,
    backgroundColor: color.muted,
    color: color.mutedForeground,
  },
  // A row that leads with a mark keeps the mark close to its text.
  markRow: { gap: space.md },
  errorMark: { backgroundColor: color.errorSurface, color: color.errorForeground },
  errorCard: { borderColor: `color-mix(in srgb, ${color.error} 40%, transparent)` },
  identity: { display: "flex", flexDirection: "column", gap: 2, flexGrow: 1, minWidth: 0 },
  name: {
    overflow: "hidden",
    fontSize: text.sm,
    fontWeight: 500,
    lineHeight: leading.sm,
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  signedInAs: {
    display: "flex",
    alignItems: "center",
    gap: space.xxs,
    minWidth: 0,
    color: color.mutedForeground,
    fontSize: text.xs,
    lineHeight: leading.xs,
  },
  waitingText: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.xs,
    flexGrow: 1,
    minWidth: 0,
  },
  strip: {
    display: "flex",
    alignItems: "center",
    gap: space.sm,
    paddingBlock: space.md,
    paddingInline: space.base,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: `color-mix(in srgb, ${color.border} 50%, transparent)`,
    borderBottomLeftRadius: `calc(${radius.large} - 1px)`,
    borderBottomRightRadius: `calc(${radius.large} - 1px)`,
    backgroundColor: `color-mix(in srgb, ${color.muted} 40%, transparent)`,
  },
  stripEnd: { justifyContent: "flex-end" },
  field: { width: 224, flexShrink: 0 },
  codeField: { flexGrow: 1, minWidth: 0 },
});

type RowRole = "status" | "alert";
const rowRoles: Partial<Record<AccountState["kind"], RowRole>> = {
  restoring: "status",
  signingIn: "status",
  error: "alert",
};

function RowText({ account }: { account: Exclude<AccountState, { kind: "signedIn" }> }) {
  const locale = useLocale();
  const role = rowRoles[account.kind];
  const { title, detail } = accountRow(account, locale);
  return (
    <div
      role={role}
      aria-live={role === "status" ? "polite" : undefined}
      {...stylex.props(settings.rowText)}
    >
      <span {...stylex.props(settings.rowTitle)}>{title}</span>
      <p {...stylex.props(settings.rowDetail)}>{detail}</p>
    </div>
  );
}

function Mark({ error = false, children }: { error?: boolean; children: ReactNode }) {
  return (
    <span aria-hidden {...stylex.props(styles.mark, error && styles.errorMark)}>
      {children}
    </span>
  );
}

function ErrorLine({ message }: { message: string }) {
  return (
    message && (
      <p role="alert" {...stylex.props(pageStyles.error, settings.note)}>
        {message}
      </p>
    )
  );
}

function SignedOutRow({ account }: { account: Extract<AccountState, { kind: "signedOut" }> }) {
  const locale = useLocale();
  const { pending, error, run } = useAction();
  return (
    <>
      <Card>
        <div {...stylex.props(settings.row, styles.markRow)}>
          <Mark>
            <CircleUserRoundIcon size={20} />
          </Mark>
          <RowText account={account} />
          <Button
            id="setting-sign-in"
            variant="secondary"
            disabled={pending}
            onClick={() => {
              void run(() => hubApi().signIn(), t(locale, "account.signInFailed"));
            }}
          >
            <GoogleIcon width={16} height={16} />
            {t(locale, "account.signInWithGoogle")}
          </Button>
        </div>
      </Card>
      <ErrorLine message={error} />
    </>
  );
}

function RestoringRow({ account }: { account: Extract<AccountState, { kind: "restoring" }> }) {
  return (
    <Card>
      <div {...stylex.props(settings.row, styles.markRow)}>
        <AvatarSpinner size={markSize} />
        <RowText account={account} />
      </div>
    </Card>
  );
}

function SigningInRow({ account }: { account: Extract<AccountState, { kind: "signingIn" }> }) {
  const locale = useLocale();
  const { pending, error, run, clearError } = useAction();
  const [pasting, setPasting] = useState(false);
  const [code, setCode] = useState("");
  const pastedCode = code.trim();
  const submitCode = () => {
    if (!pastedCode || pending) return;
    void run(() => hubApi().submitSignInCode(pastedCode), t(locale, "account.checkCodeFailed"));
  };
  return (
    <>
      <Card>
        <div {...stylex.props(settings.row, styles.markRow)}>
          <AvatarSpinner size={markSize} />
          <div {...stylex.props(styles.waitingText)}>
            <RowText account={account} />
            {!pasting && (
              <Button variant="text" onClick={() => setPasting(true)}>
                {t(locale, "account.pasteCodeInstead")}
              </Button>
            )}
          </div>
          <Button
            variant="secondary"
            disabled={account.purpose === "deleteAccount" && account.phase === "finishing"}
            onClick={() => {
              void run(() => hubApi().cancelSignIn(), t(locale, "account.cancelSignInFailed"));
            }}
          >
            {t(locale, "account.cancelSignIn")}
          </Button>
        </div>
        {pasting && (
          <div {...stylex.props(styles.strip)}>
            <span {...stylex.props(styles.codeField)}>
              <Input
                id="setting-sign-in-code"
                aria-label={t(locale, "account.signInCode")}
                autoComplete="off"
                autoFocus
                spellCheck={false}
                placeholder={t(locale, "account.signInCodePlaceholder")}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  clearError();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) submitCode();
                }}
              />
            </span>
            <Button disabled={!pastedCode || pending} onClick={submitCode}>
              {t(locale, "account.continue")}
            </Button>
          </div>
        )}
      </Card>
      <ErrorLine message={error} />
    </>
  );
}

function NameField({
  id,
  label,
  value,
  disabled,
  readOnly,
  onChange,
  onEnter,
}: {
  id: string;
  label: string;
  value: string;
  disabled: boolean;
  readOnly: boolean;
  onChange: (value: string) => void;
  onEnter: () => void;
}) {
  return (
    <div {...stylex.props(settings.row, disabled && settings.disabled)}>
      <label htmlFor={id} {...stylex.props(settings.rowText, settings.rowTitle)}>
        {label}
      </label>
      <span {...stylex.props(styles.field)}>
        <Input
          id={id}
          value={value}
          maxLength={ACCOUNT_NAME_MAX_LENGTH}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          readOnly={readOnly}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) onEnter();
          }}
        />
      </span>
    </div>
  );
}

function SignedInRow({
  account,
  signInGate,
}: {
  account: Extract<AccountState, { kind: "signedIn" }>;
  signInGate: boolean;
}) {
  const locale = useLocale();
  const { pending, error, run, clearError } = useAction();
  const signOut = useSignOutConfirm(signInGate, () => {
    void run(() => hubApi().signOut(), t(locale, "account.signOutFailed"));
  });
  const deletion = account.deletion;
  const [draft, setDraft] = useState<AccountName | null>(null);
  const shown = draft ?? account;
  const name = { firstName: shown.firstName.trim(), lastName: shown.lastName.trim() };
  const changed = name.firstName !== account.firstName || name.lastName !== account.lastName;
  const canSave = !pending && deletion === undefined && changed && name.firstName !== "";
  useHoldNavigation(changed);
  const edit = (patch: Partial<AccountName>) => {
    setDraft({ firstName: shown.firstName, lastName: shown.lastName, ...patch });
    clearError();
  };
  const save = () => {
    if (!canSave) return;
    void run(
      async () => {
        await hubApi().updateAccountName(name);
        setDraft(null);
      },
      t(locale, "account.saveNameFailed"),
    );
  };
  const cancelDeletion = () => {
    void run(() => hubApi().cancelAccountDeletion(), t(locale, "account.cancelDeletionFailed"));
  };
  return (
    <>
      <Card>
        <div {...stylex.props(settings.row, styles.markRow)}>
          <Avatar identity={account} size={markSize} />
          <div {...stylex.props(styles.identity)}>
            <span {...stylex.props(styles.name)}>{accountName(account, locale)}</span>
            <span {...stylex.props(styles.signedInAs)}>
              {t(locale, "account.signedInAs")} <HiddenEmail email={account.email} />
            </span>
          </div>
          <Button
            id="setting-sign-out"
            variant="secondary"
            disabled={pending || deletion !== undefined}
            onClick={signOut.ask}
          >
            {t(locale, "account.signOut")}
          </Button>
        </div>
        {account.notice && (
          <p role="status" {...stylex.props(styles.strip, settings.rowDetail)}>
            {account.notice}
          </p>
        )}
      </Card>

      <Section label={t(locale, "account.profile")}>
        <Card>
          <NameField
            id="setting-first-name"
            label={t(locale, "account.firstName")}
            value={shown.firstName}
            disabled={deletion !== undefined}
            readOnly={pending}
            onChange={(firstName) => edit({ firstName })}
            onEnter={save}
          />
          <NameField
            id="setting-last-name"
            label={t(locale, "account.lastName")}
            value={shown.lastName}
            disabled={deletion !== undefined}
            readOnly={pending}
            onChange={(lastName) => edit({ lastName })}
            onEnter={save}
          />
          <div {...stylex.props(styles.strip, styles.stripEnd)}>
            <Button id="setting-save-name" disabled={!canSave} onClick={save}>
              {t(locale, "account.save")}
            </Button>
          </div>
        </Card>
        <ErrorLine message={error} />
      </Section>

      <Section label={t(locale, "account.danger")}>
        <Card>
          <div {...stylex.props(settings.row)}>
            <div {...stylex.props(settings.rowText)}>
              <span {...stylex.props(settings.rowTitle)}>{t(locale, "account.deleteAccount")}</span>
              <p {...stylex.props(settings.rowDetail)}>
                {t(locale, "account.deleteAccountDetail")}
              </p>
            </div>
            <Button
              id="setting-delete-account"
              variant="ghostDestructive"
              disabled={pending || deletion !== undefined}
              onClick={() => {
                void run(
                  () => hubApi().requestAccountDeletion(),
                  t(locale, "account.startDeletionFailed"),
                );
              }}
            >
              <Trash2Icon size={16} aria-hidden />
              {deletion?.kind === "deleting"
                ? t(locale, "account.deleting")
                : t(locale, "account.deleteAccount")}
            </Button>
          </div>
          {(deletion?.kind === "reauthRequired" || deletion?.kind === "reauthFailed") && (
            <div {...stylex.props(settings.row)}>
              <p role="alert" {...stylex.props(settings.rowText, settings.rowDetail)}>
                {deletion.message}
              </p>
              <div {...stylex.props(settings.actions)}>
                <Button
                  disabled={pending}
                  onClick={() => {
                    void run(() => hubApi().signIn(), t(locale, "account.signInFailed"));
                  }}
                >
                  {deletion.kind === "reauthFailed"
                    ? t(locale, "account.retry")
                    : t(locale, "account.signInAgain")}
                </Button>
                <Button variant="secondary" disabled={pending} onClick={cancelDeletion}>
                  {t(locale, "account.cancelDeletion")}
                </Button>
              </div>
            </div>
          )}
          {deletion?.kind === "revoking" && (
            <div role="status" {...stylex.props(settings.row, settings.rowDetail)}>
              {t(locale, "account.endingPreviousSignIn")}
            </div>
          )}
          {(deletion?.kind === "failed" || deletion?.kind === "revocationFailed") && (
            <div {...stylex.props(settings.row)}>
              <p role="alert" {...stylex.props(settings.rowText, pageStyles.error)}>
                {deletion.message}
              </p>
              <div {...stylex.props(settings.actions)}>
                <Button
                  disabled={pending}
                  onClick={() => {
                    void run(
                      () => hubApi().retryAccountDeletion(),
                      t(locale, "account.retryDeletionFailed"),
                    );
                  }}
                >
                  {t(locale, "account.retry")}
                </Button>
                <Button variant="secondary" disabled={pending} onClick={cancelDeletion}>
                  {t(locale, "account.cancelDeletion")}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </Section>

      <ConfirmDialog
        open={deletion?.kind === "confirming"}
        onOpenChange={(open) => {
          if (!open) cancelDeletion();
        }}
        title={t(locale, "account.deleteDialogTitle")}
        description={t(locale, "account.deleteDialogDescription", { email: account.email })}
        actions={[
          {
            label: t(locale, "account.deleteAccount"),
            variant: "destructive",
            onClick: () => {
              void run(() => hubApi().confirmAccountDeletion(), t(locale, "account.deleteFailed"));
            },
          },
        ]}
      />
      {signOut.dialog}
    </>
  );
}

function ErrorRow({ account }: { account: Extract<AccountState, { kind: "error" }> }) {
  const locale = useLocale();
  const { pending, error, run } = useAction();
  return (
    <>
      <Card style={styles.errorCard}>
        <div {...stylex.props(settings.row, styles.markRow)}>
          <Mark error>
            <CircleAlertIcon size={20} />
          </Mark>
          <RowText account={account} />
          <div {...stylex.props(settings.actions)}>
            <Button
              disabled={pending}
              onClick={() => {
                void run(() => hubApi().signIn(), t(locale, "account.signInFailed"));
              }}
            >
              {t(locale, "account.retry")}
            </Button>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => {
                void run(
                  () => hubApi().dismissAccountError(),
                  t(locale, "account.dismissErrorFailed"),
                );
              }}
            >
              {t(locale, "account.dismiss")}
            </Button>
          </div>
        </div>
      </Card>
      <ErrorLine message={error} />
    </>
  );
}

function AccountRow({ account, signInGate }: { account: AccountState; signInGate: boolean }) {
  const locale = useLocale();
  switch (account.kind) {
    case "unavailable": {
      const { title, detail } = accountRow(account, locale);
      return (
        <Card>
          <EmptyState icon={<UserRoundXIcon size={20} />} title={title} description={detail} />
        </Card>
      );
    }
    case "restoring":
      return <RestoringRow account={account} />;
    case "signedOut":
      return <SignedOutRow account={account} />;
    case "signingIn":
      return <SigningInRow account={account} />;
    case "signedIn":
      return <SignedInRow key={account.email} account={account} signInGate={signInGate} />;
    case "error":
      return <ErrorRow account={account} />;
    default: {
      const exhaustive: never = account;
      return exhaustive;
    }
  }
}

export function AccountSettings({
  account,
  signInGate,
}: {
  account: AccountState;
  signInGate: boolean;
}) {
  return (
    <div {...stylex.props(settings.page)}>
      <AccountRow account={account} signInGate={signInGate} />
    </div>
  );
}
