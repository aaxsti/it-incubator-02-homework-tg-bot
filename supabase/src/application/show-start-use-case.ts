import { showCommandsUseCase } from "./show-commands-use-case.ts";

export const showStartUseCase = {
  execute(firstName = "") {
    return {
      ok: true,
      data: {
        firstName: firstName.trim(),
        commands: showCommandsUseCase.execute().data,
      },
    };
  },
};
