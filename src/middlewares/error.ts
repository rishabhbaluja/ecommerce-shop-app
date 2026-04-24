const express = require("express");

exports.get404 = (req: express.Request, res: express.Response, next: express.NextFunction) => {
  res
    .status(404)
    .render("errors/404", { pageTitle: "Page Not Found", path: "/404" });
};
