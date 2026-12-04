import { app } from "./app";

const port = 4001;

app.listen(port, () => {
  console.log(`Supplier APIs listening on port ${port}`);
});
