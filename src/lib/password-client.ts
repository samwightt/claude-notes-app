type Outcome = { data?: unknown; error?: { message?: string } | null } | null | undefined;
type Post = (path: string, init: { method: "POST"; body: unknown }) => Promise<Outcome>;

export type PasswordResult = { error?: { message?: string } | null } | null | undefined;

export type PasswordClient = {
  set: (input: {
    username?: string;
    newPassword: string;
    currentPassword?: string;
  }) => Promise<PasswordResult>;
  remove: (currentPassword: string) => Promise<PasswordResult>;
};

export type SignInClient = {
  signIn: (input: { username: string; password: string }) => Promise<PasswordResult>;
  signUp: (input: {
    context: string;
    username: string;
    password: string;
  }) => Promise<PasswordResult>;
};

export const passwordPaths = {
  signIn: "/magpie/password/sign-in",
  signUp: "/magpie/password/sign-up",
  set: "/magpie/password/set",
  remove: "/magpie/password/remove",
} as const;

export function createPasswordClients(post: Post): {
  settings: PasswordClient;
  access: SignInClient;
} {
  const call = (path: string, body: unknown) => post(path, { method: "POST", body });
  return {
    settings: {
      set: (input) => call(passwordPaths.set, input),
      remove: (currentPassword) => call(passwordPaths.remove, { currentPassword }),
    },
    access: {
      signIn: (input) => call(passwordPaths.signIn, input),
      signUp: (input) => call(passwordPaths.signUp, input),
    },
  };
}
