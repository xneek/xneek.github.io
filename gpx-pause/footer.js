footerControls.innerHTML = "";

Object.entries(opts).forEach(([k, v]) => {
  const out = crEl(
    "output",
    { id: `out_${k}`, ...(optsConfig[k].outputProps ?? {}) },
    String(optsConfig[k]?.out ? optsConfig[k].out(opts[k]) : opts[k]),
  );
  const inp = crEl("input", {
    type: "range",
    id: `inp_${k}`,
    value: opts[k].toString(),
    e: {
      input: (e) => {
        opts[k] = +e.target.value;
        out.textContent = optsConfig[k]?.out
          ? optsConfig[k].out(opts[k])
          : opts[k];
      },
      change: draw,
    },
    ...(optsConfig[k].inputProps ?? {}),
  });

  footerControls.append(
    crEl(
      "div",
      { c: "inpG" },
      crEl(
        "span",
        crEl(
          "small",
          { title: optsConfig[k].title },
          optsConfig[k].label ?? optsConfig[k].title,
        ),
        out,
      ),
      inp,
    ),
  );
});