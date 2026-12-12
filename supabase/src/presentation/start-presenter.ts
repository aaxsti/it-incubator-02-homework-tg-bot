export const startPresenter = {
  format({
    data: { firstName, examples },
  }: {
    data: { firstName: string; examples: string[] };
  }) {
    const greeting = firstName ? `👋 Привет, ${firstName}!` : "👋 Привет!";
    return `${greeting} Я умею конвертировать валюты, показывать погоду, шутить, присылать фото собак и рассказывать факты на английском.\nПопробуй, например:\n${examples.join("\n")}`;
  },
};
