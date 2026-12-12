import type { showCommandsUseCase } from "../application/show-commands-use-case.ts";
import { commandHelp } from "./command-help.ts";

export const commandsPresenter = {
  format(result: ReturnType<typeof showCommandsUseCase.execute>) {
    const lines = result.data.map((name) => {
      const { args, description, example } = commandHelp[name];
      const signature = args ? `${name} ${args}` : name;
      const examplePart = example ? `, например ${example}` : "";

      return `${signature} - ${description}${examplePart}`;
    });

    return `Рад буду помочь, выбери команду:\n${lines.join("\n")}`;
  },
};
