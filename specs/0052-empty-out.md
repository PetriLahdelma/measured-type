# Spec 0052: an empty report name is refused at once

`--out=` with nothing after it passed the check of the report’s place, because
an empty name resolves to the current folder. The command then audited the whole
page and failed when it wrote the report. Found in a review of spec 0051.

## Requirements

- **EO1** The command refuses an empty report name before it reads the page,
  with the usage line and exit code 2, whether it is given as `--out=`,
  `--out ""` or a last `--out`.
