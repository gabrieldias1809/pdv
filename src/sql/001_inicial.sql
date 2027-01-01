-- ============================================================
-- PDV de bar: estrutura inicial do banco (SQLite)
--
-- REGRAS QUE VALEM PARA O BANCO TODO
-- 1. Dinheiro é sempre INTEIRO, em centavos. R$ 8,50 = 850.
-- 2. Nada que mexe com dinheiro ou estoque é apagado. Errou? Cancela
--    ou estorna, e fica registrado quem fez e por quê.
-- 3. Datas ficam em UTC. A tela converte para o horário local.
--
-- O app precisa rodar isto em TODA conexão que abrir:
--   PRAGMA foreign_keys = ON;     (faz as ligações entre tabelas valerem)
--   PRAGMA busy_timeout = 5000;   (espera em vez de dar erro se ocupado)
-- ============================================================
PRAGMA journal_mode = WAL;   -- o painel do dono lê enquanto o caixa grava
PRAGMA foreign_keys = ON;

BEGIN;

-- ---------- 1. PERSONALIZAÇÃO E PESSOAS ----------

-- Nome do bar, cores, logo, taxa de serviço. É o que muda por cliente.
CREATE TABLE configuracoes (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);

-- Cada pessoa entra com um PIN. Guardamos só o hash, nunca o PIN.
CREATE TABLE usuarios (
  id        INTEGER PRIMARY KEY,
  nome      TEXT NOT NULL,
  perfil    TEXT NOT NULL CHECK (perfil IN ('admin','operador')),
  pin_hash  TEXT NOT NULL,
  ativo     INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0,1)),
  criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------- 2. PRODUTOS ----------

CREATE TABLE categorias (
  id    INTEGER PRIMARY KEY,
  nome  TEXT NOT NULL UNIQUE,
  ordem INTEGER NOT NULL DEFAULT 0
);

-- Cada linha é um botão com foto na tela de venda.
-- Produto fora de linha fica ativo = 0, para não quebrar o histórico.
CREATE TABLE produtos (
  id               INTEGER PRIMARY KEY,
  categoria_id     INTEGER NOT NULL REFERENCES categorias(id),
  nome             TEXT NOT NULL,
  imagem           TEXT,              -- 'foto:arquivo.jpg' ou 'desenho:garrafa'
  codigo_barras    TEXT UNIQUE,
  preco_centavos   INTEGER NOT NULL CHECK (preco_centavos >= 0),
  custo_centavos   INTEGER NOT NULL DEFAULT 0 CHECK (custo_centavos >= 0),
  controla_estoque INTEGER NOT NULL DEFAULT 1 CHECK (controla_estoque IN (0,1)),
  estoque_minimo   INTEGER NOT NULL DEFAULT 0,
  ordem            INTEGER NOT NULL DEFAULT 0,
  ativo            INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0,1))
);
CREATE INDEX idx_produtos_categoria ON produtos(categoria_id, ativo, ordem);

-- COMBO é um produto comum (tem foto, nome e preço próprio) que aponta
-- para outros produtos. Balde com 5 cervejas = 1 linha com quantidade 5.
-- O combo não tem estoque próprio: vender um baixa o que vai dentro.
CREATE TABLE combo_itens (
  combo_id   INTEGER NOT NULL REFERENCES produtos(id),
  produto_id INTEGER NOT NULL REFERENCES produtos(id),
  quantidade INTEGER NOT NULL CHECK (quantidade > 0),
  PRIMARY KEY (combo_id, produto_id),
  CHECK (combo_id <> produto_id)
);
CREATE INDEX idx_combo_produto ON combo_itens(produto_id);

-- ---------- 3. TURNO DE CAIXA ----------

-- Abre com o troco inicial, fecha com o dinheiro contado.
-- Os relatórios usam data_movimento: venda de 1h da manhã de domingo
-- pertence à noite de sábado.
CREATE TABLE turnos (
  id                INTEGER PRIMARY KEY,
  data_movimento    TEXT NOT NULL,     -- 'AAAA-MM-DD'
  aberto_por        INTEGER NOT NULL REFERENCES usuarios(id),
  aberto_em         TEXT NOT NULL DEFAULT (datetime('now')),
  fundo_centavos    INTEGER NOT NULL DEFAULT 0 CHECK (fundo_centavos >= 0),
  fechado_por       INTEGER REFERENCES usuarios(id),
  fechado_em        TEXT,
  contado_centavos  INTEGER CHECK (contado_centavos >= 0),
  CHECK ((fechado_em IS NULL AND fechado_por IS NULL AND contado_centavos IS NULL)
      OR (fechado_em IS NOT NULL AND fechado_por IS NOT NULL AND contado_centavos IS NOT NULL))
);
-- Só pode existir UM turno aberto por vez.
CREATE UNIQUE INDEX idx_turno_aberto ON turnos((1)) WHERE fechado_em IS NULL;

-- Dinheiro que entra ou sai da gaveta sem ser venda.
CREATE TABLE caixa_movimentos (
  id             INTEGER PRIMARY KEY,
  turno_id       INTEGER NOT NULL REFERENCES turnos(id),
  tipo           TEXT NOT NULL CHECK (tipo IN ('suprimento','sangria','despesa')),
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  motivo         TEXT NOT NULL,
  usuario_id     INTEGER NOT NULL REFERENCES usuarios(id),
  criado_em      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_caixa_mov_turno ON caixa_movimentos(turno_id);

-- ---------- 4. VENDAS E MESAS ----------

CREATE TABLE mesas (
  id     INTEGER PRIMARY KEY,
  numero INTEGER NOT NULL UNIQUE,
  ativa  INTEGER NOT NULL DEFAULT 1 CHECK (ativa IN (0,1))
);

-- Venda de balcão e conta de mesa são a MESMA coisa: a conta é só
-- uma venda que demora mais para fechar.
CREATE TABLE vendas (
  id                  INTEGER PRIMARY KEY,
  mesa_id             INTEGER REFERENCES mesas(id),  -- vazio = balcão
  cliente_nome        TEXT,
  status              TEXT NOT NULL DEFAULT 'aberta'
                      CHECK (status IN ('aberta','paga','cancelada')),
  desconto_centavos   INTEGER NOT NULL DEFAULT 0 CHECK (desconto_centavos >= 0),
  acrescimo_centavos  INTEGER NOT NULL DEFAULT 0 CHECK (acrescimo_centavos >= 0), -- ex.: 10%
  aberta_por          INTEGER NOT NULL REFERENCES usuarios(id),
  aberta_em           TEXT NOT NULL DEFAULT (datetime('now')),
  finalizada_em       TEXT,
  cancelada_por       INTEGER REFERENCES usuarios(id),
  motivo_cancelamento TEXT,
  CHECK (status <> 'cancelada' OR (cancelada_por IS NOT NULL AND motivo_cancelamento IS NOT NULL))
);
CREATE INDEX idx_vendas_abertas ON vendas(mesa_id) WHERE status = 'aberta';

-- Nome, preço e custo são COPIADOS na hora da venda. Se a cerveja
-- subir amanhã, o relatório de hoje continua certo.
CREATE TABLE venda_itens (
  id                  INTEGER PRIMARY KEY,
  venda_id            INTEGER NOT NULL REFERENCES vendas(id),
  produto_id          INTEGER NOT NULL REFERENCES produtos(id),
  nome_produto        TEXT NOT NULL,
  quantidade          INTEGER NOT NULL CHECK (quantidade > 0),
  preco_unit_centavos INTEGER NOT NULL CHECK (preco_unit_centavos >= 0),
  custo_unit_centavos INTEGER NOT NULL DEFAULT 0 CHECK (custo_unit_centavos >= 0),
  usuario_id          INTEGER NOT NULL REFERENCES usuarios(id),
  criado_em           TEXT NOT NULL DEFAULT (datetime('now')),
  cancelado_em        TEXT,
  cancelado_por       INTEGER REFERENCES usuarios(id),
  motivo_cancelamento TEXT,
  CHECK (cancelado_em IS NULL OR (cancelado_por IS NOT NULL AND motivo_cancelamento IS NOT NULL))
);
CREATE INDEX idx_itens_venda   ON venda_itens(venda_id);
CREATE INDEX idx_itens_produto ON venda_itens(produto_id);

-- Uma venda pode ter VÁRIOS pagamentos: é assim que o misto funciona.
-- O pagamento guarda o turno em que o dinheiro entrou.
CREATE TABLE pagamentos (
  id                INTEGER PRIMARY KEY,
  venda_id          INTEGER NOT NULL REFERENCES vendas(id),
  turno_id          INTEGER NOT NULL REFERENCES turnos(id),
  tipo              TEXT NOT NULL DEFAULT 'pagamento' CHECK (tipo IN ('pagamento','estorno')),
  forma             TEXT NOT NULL CHECK (forma IN ('dinheiro','pix','debito','credito')),
  valor_centavos    INTEGER NOT NULL CHECK (valor_centavos > 0), -- quanto abate da conta
  recebido_centavos INTEGER,           -- nota entregue; troco = recebido - valor
  usuario_id        INTEGER NOT NULL REFERENCES usuarios(id),
  criado_em         TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (recebido_centavos IS NULL
      OR (forma = 'dinheiro' AND tipo = 'pagamento' AND recebido_centavos >= valor_centavos))
);
CREATE INDEX idx_pag_venda ON pagamentos(venda_id);
CREATE INDEX idx_pag_turno ON pagamentos(turno_id);

-- ---------- 5. ESTOQUE ----------

-- Funciona como extrato de banco: só entram linhas, e o saldo é a soma.
-- Positivo = entrou, negativo = saiu.
CREATE TABLE estoque_movimentos (
  id                  INTEGER PRIMARY KEY,
  produto_id          INTEGER NOT NULL REFERENCES produtos(id),
  tipo                TEXT NOT NULL CHECK (tipo IN ('compra','venda','devolucao','perda','ajuste')),
  quantidade          INTEGER NOT NULL CHECK (quantidade <> 0),
  custo_unit_centavos INTEGER CHECK (custo_unit_centavos >= 0),
  venda_item_id       INTEGER REFERENCES venda_itens(id),
  motivo              TEXT,
  usuario_id          INTEGER NOT NULL REFERENCES usuarios(id),
  criado_em           TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((tipo IN ('compra','devolucao') AND quantidade > 0)
      OR (tipo IN ('venda','perda')      AND quantidade < 0)
      OR  tipo = 'ajuste')
);
CREATE INDEX idx_estoque_produto ON estoque_movimentos(produto_id, quantidade);
CREATE INDEX idx_estoque_item    ON estoque_movimentos(venda_item_id);

-- ---------- 6. VIEWS: consultas prontas ----------

CREATE VIEW vw_estoque AS
SELECT p.id AS produto_id, p.nome, p.estoque_minimo,
       COALESCE((SELECT SUM(m.quantidade) FROM estoque_movimentos m WHERE m.produto_id = p.id), 0) AS saldo
FROM produtos p WHERE p.controla_estoque = 1;

-- Custo de cada produto. O do combo é a soma do que vai dentro.
-- O app copia este custo para o item na hora da venda.
CREATE VIEW vw_produto_custo AS
SELECT p.id AS produto_id,
       COALESCE((SELECT SUM(c.quantidade * x.custo_centavos)
                 FROM combo_itens c JOIN produtos x ON x.id = c.produto_id
                 WHERE c.combo_id = p.id), p.custo_centavos) AS custo_centavos
FROM produtos p;

CREATE VIEW vw_venda_totais AS
SELECT t.*, t.total_centavos - t.pago_centavos AS falta_centavos
FROM (
  SELECT v.id AS venda_id, v.status, v.mesa_id,
    COALESCE((SELECT SUM(i.quantidade * i.preco_unit_centavos) FROM venda_itens i
              WHERE i.venda_id = v.id AND i.cancelado_em IS NULL), 0)
      - v.desconto_centavos + v.acrescimo_centavos AS total_centavos,
    COALESCE((SELECT SUM(CASE g.tipo WHEN 'pagamento' THEN g.valor_centavos ELSE -g.valor_centavos END)
              FROM pagamentos g WHERE g.venda_id = v.id), 0) AS pago_centavos
  FROM vendas v
) t;

-- Quanto entrou em cada forma de pagamento, por noite de trabalho.
CREATE VIEW vw_entradas_por_dia AS
SELECT t.data_movimento, g.forma,
       SUM(CASE g.tipo WHEN 'pagamento' THEN g.valor_centavos ELSE -g.valor_centavos END) AS valor_centavos
FROM pagamentos g JOIN turnos t ON t.id = g.turno_id
GROUP BY t.data_movimento, g.forma;

-- Quanto deveria ter na gaveta, e a diferença para o que foi contado.
CREATE VIEW vw_fechamento_turno AS
SELECT x.*, x.contado_centavos - x.esperado_centavos AS diferenca_centavos
FROM (
  SELECT t.id AS turno_id, t.data_movimento, t.contado_centavos,
    t.fundo_centavos
    + COALESCE((SELECT SUM(CASE g.tipo WHEN 'pagamento' THEN g.valor_centavos ELSE -g.valor_centavos END)
                FROM pagamentos g WHERE g.turno_id = t.id AND g.forma = 'dinheiro'), 0)
    + COALESCE((SELECT SUM(CASE c.tipo WHEN 'suprimento' THEN c.valor_centavos ELSE -c.valor_centavos END)
                FROM caixa_movimentos c WHERE c.turno_id = t.id), 0) AS esperado_centavos
  FROM turnos t
) x;

-- Ranking de produtos. O dia é o do turno em que a conta foi quitada.
-- Lucro aqui é bruto: não desconta desconto da venda nem despesas.
CREATE VIEW vw_produtos_vendidos AS
SELECT d.data_movimento, i.produto_id, p.nome,
       SUM(i.quantidade) AS quantidade,
       SUM(i.quantidade * i.preco_unit_centavos) AS vendido_centavos,
       SUM(i.quantidade * (i.preco_unit_centavos - i.custo_unit_centavos)) AS lucro_bruto_centavos
FROM venda_itens i
JOIN vendas v   ON v.id = i.venda_id AND v.status = 'paga'
JOIN produtos p ON p.id = i.produto_id
JOIN (SELECT g.venda_id, MAX(t.data_movimento) AS data_movimento
      FROM pagamentos g JOIN turnos t ON t.id = g.turno_id GROUP BY g.venda_id) d ON d.venda_id = v.id
WHERE i.cancelado_em IS NULL
GROUP BY d.data_movimento, i.produto_id;

-- Unidades que saíram de verdade, somando avulsas e dentro de combos.
-- O ranking acima mostra "Balde: 3"; este mostra "Cerveja: 15".
CREATE VIEW vw_unidades_vendidas AS
SELECT d.data_movimento, m.produto_id, p.nome, -SUM(m.quantidade) AS unidades
FROM estoque_movimentos m
JOIN venda_itens i ON i.id = m.venda_item_id AND i.cancelado_em IS NULL
JOIN vendas v      ON v.id = i.venda_id AND v.status = 'paga'
JOIN produtos p    ON p.id = m.produto_id
JOIN (SELECT g.venda_id, MAX(t.data_movimento) AS data_movimento
      FROM pagamentos g JOIN turnos t ON t.id = g.turno_id GROUP BY g.venda_id) d ON d.venda_id = v.id
WHERE m.tipo = 'venda'
GROUP BY d.data_movimento, m.produto_id;

-- ---------- 7. TRIGGERS: regras que o banco aplica sozinho ----------

-- Lançou o item: baixa o estoque na hora (a garrafa já saiu da geladeira).
CREATE TRIGGER trg_item_baixa_estoque AFTER INSERT ON venda_itens
WHEN (SELECT controla_estoque FROM produtos WHERE id = NEW.produto_id) = 1
BEGIN
  INSERT INTO estoque_movimentos (produto_id, tipo, quantidade, venda_item_id, usuario_id)
  VALUES (NEW.produto_id, 'venda', -NEW.quantidade, NEW.id, NEW.usuario_id);
END;

-- Lançou um combo: baixa cada produto que vai dentro dele.
-- Cancelar devolve tudo pelas mesmas regras dos outros itens.
CREATE TRIGGER trg_combo_baixa_estoque AFTER INSERT ON venda_itens
BEGIN
  INSERT INTO estoque_movimentos (produto_id, tipo, quantidade, venda_item_id, usuario_id)
  SELECT c.produto_id, 'venda', -c.quantidade * NEW.quantidade, NEW.id, NEW.usuario_id
  FROM combo_itens c JOIN produtos p ON p.id = c.produto_id
  WHERE c.combo_id = NEW.produto_id AND p.controla_estoque = 1;
END;

-- Combo não controla estoque próprio, e não existe combo dentro de combo.
CREATE TRIGGER trg_combo_valida_ins BEFORE INSERT ON combo_itens
BEGIN
  SELECT RAISE(ABORT, 'O combo não pode ter estoque próprio')
  WHERE (SELECT controla_estoque FROM produtos WHERE id = NEW.combo_id) = 1;
  SELECT RAISE(ABORT, 'Não é permitido combo dentro de combo')
  WHERE EXISTS (SELECT 1 FROM combo_itens WHERE combo_id = NEW.produto_id)
     OR EXISTS (SELECT 1 FROM combo_itens WHERE produto_id = NEW.combo_id);
END;
CREATE TRIGGER trg_combo_troca BEFORE UPDATE OF combo_id, produto_id ON combo_itens
BEGIN SELECT RAISE(ABORT, 'Para trocar o produto, remova a linha e inclua outra'); END;
CREATE TRIGGER trg_combo_estoque_proprio BEFORE UPDATE OF controla_estoque ON produtos
WHEN NEW.controla_estoque = 1 AND EXISTS (SELECT 1 FROM combo_itens WHERE combo_id = NEW.id)
BEGIN SELECT RAISE(ABORT, 'O combo não pode ter estoque próprio'); END;

-- Cancelou o item: devolve ao estoque.
CREATE TRIGGER trg_item_devolve_estoque AFTER UPDATE OF cancelado_em ON venda_itens
WHEN OLD.cancelado_em IS NULL AND NEW.cancelado_em IS NOT NULL
BEGIN
  INSERT INTO estoque_movimentos (produto_id, tipo, quantidade, venda_item_id, motivo, usuario_id)
  SELECT produto_id, 'devolucao', -quantidade, NEW.id, NEW.motivo_cancelamento, NEW.cancelado_por
  FROM estoque_movimentos WHERE venda_item_id = NEW.id AND tipo = 'venda';
END;

-- Cancelou a venda inteira: devolve tudo que ainda valia.
CREATE TRIGGER trg_venda_cancelada_devolve AFTER UPDATE OF status ON vendas
WHEN OLD.status <> 'cancelada' AND NEW.status = 'cancelada'
BEGIN
  INSERT INTO estoque_movimentos (produto_id, tipo, quantidade, venda_item_id, motivo, usuario_id)
  SELECT m.produto_id, 'devolucao', -m.quantidade, i.id, NEW.motivo_cancelamento, NEW.cancelada_por
  FROM venda_itens i JOIN estoque_movimentos m ON m.venda_item_id = i.id AND m.tipo = 'venda'
  WHERE i.venda_id = NEW.id AND i.cancelado_em IS NULL;
END;

-- Só se mexe em venda aberta.
CREATE TRIGGER trg_item_so_em_aberta BEFORE INSERT ON venda_itens
WHEN (SELECT status FROM vendas WHERE id = NEW.venda_id) <> 'aberta'
BEGIN SELECT RAISE(ABORT, 'Esta venda não está aberta'); END;

-- Item lançado não é editado: só pode ser cancelado, uma vez.
CREATE TRIGGER trg_item_imutavel BEFORE UPDATE ON venda_itens
WHEN OLD.cancelado_em IS NOT NULL OR NEW.cancelado_em IS NULL
  OR (SELECT status FROM vendas WHERE id = OLD.venda_id) <> 'aberta'
  OR NEW.id <> OLD.id OR NEW.venda_id <> OLD.venda_id OR NEW.produto_id <> OLD.produto_id
  OR NEW.nome_produto <> OLD.nome_produto OR NEW.quantidade <> OLD.quantidade
  OR NEW.preco_unit_centavos <> OLD.preco_unit_centavos
  OR NEW.custo_unit_centavos <> OLD.custo_unit_centavos OR NEW.usuario_id <> OLD.usuario_id
BEGIN SELECT RAISE(ABORT, 'Item lançado só pode ser cancelado, com a venda aberta'); END;

CREATE TRIGGER trg_venda_nasce_aberta BEFORE INSERT ON vendas
WHEN NEW.status <> 'aberta'
BEGIN SELECT RAISE(ABORT, 'Toda venda começa aberta'); END;

-- Não fecha faltando dinheiro, nem vazia.
CREATE TRIGGER trg_venda_fechar BEFORE UPDATE OF status ON vendas
WHEN OLD.status = 'aberta' AND NEW.status = 'paga'
BEGIN
  SELECT RAISE(ABORT, 'Venda sem itens') WHERE NOT EXISTS
    (SELECT 1 FROM venda_itens WHERE venda_id = NEW.id AND cancelado_em IS NULL);
  SELECT RAISE(ABORT, 'O valor pago não bate com o total')
  WHERE (SELECT falta_centavos FROM vw_venda_totais WHERE venda_id = NEW.id) <> 0;
END;

-- Para cancelar uma venda com dinheiro dentro, antes estorna.
CREATE TRIGGER trg_venda_cancelar BEFORE UPDATE OF status ON vendas
WHEN NEW.status = 'cancelada'
 AND (SELECT pago_centavos FROM vw_venda_totais WHERE venda_id = NEW.id) <> 0
BEGIN SELECT RAISE(ABORT, 'Estorne os pagamentos antes de cancelar'); END;

-- Venda paga só muda para cancelada; cancelada não muda mais.
CREATE TRIGGER trg_venda_finalizada BEFORE UPDATE ON vendas
WHEN OLD.status = 'cancelada'
  OR (OLD.status = 'paga' AND (NEW.status <> 'cancelada'
      OR NEW.desconto_centavos <> OLD.desconto_centavos
      OR NEW.acrescimo_centavos <> OLD.acrescimo_centavos))
BEGIN SELECT RAISE(ABORT, 'Venda finalizada não pode ser alterada'); END;

CREATE TRIGGER trg_pagamento_valida BEFORE INSERT ON pagamentos
BEGIN
  SELECT RAISE(ABORT, 'O caixa está fechado')
  WHERE (SELECT fechado_em FROM turnos WHERE id = NEW.turno_id) IS NOT NULL;
  SELECT RAISE(ABORT, 'Esta venda não está aberta')
  WHERE NEW.tipo = 'pagamento' AND (SELECT status FROM vendas WHERE id = NEW.venda_id) <> 'aberta';
  SELECT RAISE(ABORT, 'Pagamento maior que o que falta')
  WHERE NEW.tipo = 'pagamento'
    AND NEW.valor_centavos > (SELECT falta_centavos FROM vw_venda_totais WHERE venda_id = NEW.venda_id);
  SELECT RAISE(ABORT, 'Estorno maior que o pago nesta forma')
  WHERE NEW.tipo = 'estorno' AND NEW.valor_centavos > COALESCE(
    (SELECT SUM(CASE tipo WHEN 'pagamento' THEN valor_centavos ELSE -valor_centavos END)
     FROM pagamentos WHERE venda_id = NEW.venda_id AND forma = NEW.forma), 0);
END;

CREATE TRIGGER trg_caixa_mov_turno BEFORE INSERT ON caixa_movimentos
WHEN (SELECT fechado_em FROM turnos WHERE id = NEW.turno_id) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'O caixa está fechado'); END;

CREATE TRIGGER trg_turno_fechado BEFORE UPDATE ON turnos
WHEN OLD.fechado_em IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'Turno fechado não pode ser alterado'); END;

-- Histórico não se edita nem se apaga.
CREATE TRIGGER trg_pag_upd     BEFORE UPDATE ON pagamentos         BEGIN SELECT RAISE(ABORT, 'Pagamento não se edita: estorne'); END;
CREATE TRIGGER trg_pag_del     BEFORE DELETE ON pagamentos         BEGIN SELECT RAISE(ABORT, 'Pagamento não se apaga: estorne'); END;
CREATE TRIGGER trg_estoque_upd BEFORE UPDATE ON estoque_movimentos BEGIN SELECT RAISE(ABORT, 'Estoque não se edita: lance um ajuste'); END;
CREATE TRIGGER trg_estoque_del BEFORE DELETE ON estoque_movimentos BEGIN SELECT RAISE(ABORT, 'Estoque não se apaga: lance um ajuste'); END;
CREATE TRIGGER trg_caixa_upd   BEFORE UPDATE ON caixa_movimentos   BEGIN SELECT RAISE(ABORT, 'Movimento de caixa não se edita'); END;
CREATE TRIGGER trg_caixa_del   BEFORE DELETE ON caixa_movimentos   BEGIN SELECT RAISE(ABORT, 'Movimento de caixa não se apaga'); END;
CREATE TRIGGER trg_item_del    BEFORE DELETE ON venda_itens        BEGIN SELECT RAISE(ABORT, 'Item não se apaga: cancele'); END;
CREATE TRIGGER trg_venda_del   BEFORE DELETE ON vendas             BEGIN SELECT RAISE(ABORT, 'Venda não se apaga: cancele'); END;
CREATE TRIGGER trg_turno_del   BEFORE DELETE ON turnos             BEGIN SELECT RAISE(ABORT, 'Turno não se apaga'); END;

PRAGMA user_version = 1;   -- versão do banco, para atualizar clientes depois
COMMIT;
