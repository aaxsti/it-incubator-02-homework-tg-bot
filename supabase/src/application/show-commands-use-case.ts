const commands = [
  "/start",
  "/convert",
  "/weather",
  "/joke",
  "/dog",
  "/fact",
] as const;

export type Command = (typeof commands)[number];

export const showCommandsUseCase = {
  execute() {
    return { ok: true, data: commands };
  },
};
