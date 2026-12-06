/**
 * Utilidad segura para lectura de banderas CLI con valor obligatorio (`--flag valor` o `--flag=valor`).
 */

/**
 * Extrae el valor asociado a una bandera CLI.
 * Lanza un error explícito si la bandera aparece sin valor o seguida inmediatamente de otra bandera `--*`.
 */
export function readCliFlagValue(argv: readonly string[], flag: string): string | undefined {
  const inlinePrefix = `${flag}=`;
  let foundValue: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === undefined) continue;

    if (token.startsWith(inlinePrefix)) {
      const value = token.slice(inlinePrefix.length).trim();
      if (!value) {
        throw new Error(`La bandera ${flag} requiere un valor explícito`);
      }
      foundValue = value;
      continue;
    }

    if (token === flag) {
      const nextToken = argv[i + 1];
      if (nextToken === undefined || nextToken.trim() === '' || nextToken.startsWith('--')) {
        throw new Error(`La bandera ${flag} requiere un valor explícito`);
      }
      foundValue = nextToken.trim();
      i += 1;
    }
  }

  return foundValue;
}
