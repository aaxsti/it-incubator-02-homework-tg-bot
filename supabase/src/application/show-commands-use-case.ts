export const showCommandsUseCase = {
  commands: [
    { name: "/start", description: "приветствие" },
    {
      name: "/convert",
      args: "<сумма> <из валюты> <в валюту>",
      description: "конвертация",
      example: "/convert 100 USD EUR",
    },
    {
      name: "/weather",
      args: "<город>",
      description: "погода сейчас",
      example: "/weather Минск",
    },
    {
      name: "/joke",
      args: "[категория]",
      description: "шутка",
      example: "/joke programming",
    },
    { name: "/dog", description: "случайное фото собаки" },
    { name: "/fact", description: "случайный факт на английском" },
  ],

  execute() {
    return {
      ok: true,
      data: showCommandsUseCase.commands,
    };
  },
};
