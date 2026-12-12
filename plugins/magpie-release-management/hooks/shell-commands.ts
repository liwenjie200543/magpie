// SPDX-License-Identifier: Apache-2.0
//
// Licensed to the Apache Software Foundation (ASF) under one
// or more contributor license agreements.  See the NOTICE file
// distributed with this work for additional information
// regarding copyright ownership.  The ASF licenses this file
// to you under the Apache License, Version 2.0 (the
// "License"); you may not use this file except in compliance
// with the License.  You may obtain a copy of the License at
//
//   http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.

// Inspect literal commands only. Never run the shell or expand variables, aliases
// or project-defined scripts. Keep quoted arguments (including messages) intact.
export function shellCommands(input: string, depth = 0): [string, ...string[]][] {
  const commands: [string, ...string[]][] = [];
  let words: string[] = [];
  let word = '';
  let quote = '';
  const substitutions: { words: string[]; word: string; quote: string }[] = [];
  const endWord = () => {
    if (word) words.push(word);
    word = '';
  };
  const endCommand = () => {
    endWord();
    let i = 0;
    while (i < words.length) {
      const token = words[i]!;
      const name = token.split('/').pop()!;
      if (/^\w+=/.test(token) || /^(?:command|env|sudo|exec|if|then|else|do|!|\{)$/.test(name)) {
        i++;
      } else if (i && token.startsWith('-')) {
        i++;
      } else {
        const args = words.slice(i + 1);
        if (depth < 3 && /^(?:bash|sh|zsh|dash)$/.test(name) && /^-[a-z]*c$/.test(args[0] ?? '') && args[1]) {
          commands.push(...shellCommands(args[1], depth + 1));
        } else {
          commands.push([name, ...args]);
        }
        break;
      }
    }
    words = [];
  };

  const text = input.replace(/\\\r?\n/g, '');
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (c === '\\' && quote !== "'" && i + 1 < text.length) {
      word += text[++i];
    } else if (quote !== "'" && c === '$' && text[i + 1] === '(') {
      // A command substitution runs even inside a double-quoted argument.
      substitutions.push({ words, word, quote });
      words = [];
      word = quote = '';
      i++;
    } else if (!quote && c === ')' && substitutions.length) {
      endCommand();
      ({ words, word, quote } = substitutions.pop()!);
    } else if (quote) {
      if (c === quote) quote = '';
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '#' && !word) {
      while (i + 1 < text.length && text[i + 1] !== '\n') i++;
    } else if (/[;&|()\n\x60]/.test(c)) {
      endCommand();
    } else if (/\s/.test(c)) {
      endWord();
    } else if (c === '>' || c === '<') {
      endWord();
      words.push(c);
    } else {
      word += c;
    }
  }
  endCommand();
  return commands;
}
