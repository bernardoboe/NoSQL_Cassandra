const express = require('express');
const cassandra = require('./cassandra');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;

app.use(express.json());

// Configuração CORS (Crucial para o frontend acessar)
app.use((req, res, next) => {
    // Permite que qualquer origem acesse (para desenvolvimento)
    res.setHeader('Access-Control-Allow-Origin', '*'); 
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    next();
});

// Endpoint auxiliar para buscar o nome de um filme pelo ID
async function getNomeFilme(id_filme) {
    try {
        const query = 'SELECT nome FROM filmes WHERE id = ?';
        const result = await cassandra.execute(query, [id_filme], { prepare: true });
        return result.rows.length > 0 ? result.rows[0].nome : 'Filme Desconhecido';
    } catch (err) {
        console.error('Erro ao buscar nome do filme:', err);
        return 'Filme Desconhecido';
    }
}

/**
 * 1. Endpoint: Carregar a lista de filmes (id e nome)
 * GET /api/filmes
 */
app.get('/api/filmes', async (req, res) => {
    try {
        const query = 'SELECT id, nome FROM filmes';
        const result = await cassandra.execute(query);
        
        const filmes = result.rows.map(row => ({
            id: row.id.toString(),
            nome: row.nome
        }));

        res.json(filmes);
    } catch (err) {
        console.error('Erro ao buscar lista de filmes:', err);
        res.status(500).json({ erro: 'Falha ao carregar filmes.' });
    }
});

/**
 * 2. Endpoint: Cadastrar um novo filme
 * POST /api/filmes
 * Body: { nome: <string> }
 */
app.post('/api/filmes', async (req, res) => {
    try {
        const { nome } = req.body;

        if (!nome) {
            return res.status(400).json({ erro: 'Nome do filme é obrigatório.' });
        }

        const id_filme = uuidv4();
        const query = 'INSERT INTO filmes (id, nome) VALUES (?, ?)';
        const params = [id_filme, nome];

        await cassandra.execute(query, params, { prepare: true });

        res.status(201).json({ id: id_filme, nome });

    } catch (err) {
        console.error('Erro ao cadastrar filme:', err);
        res.status(500).json({ erro: 'Falha ao cadastrar filme.' });
    }
});

/**
 * 3. Endpoint: Avaliar e armazenar a avaliação do filme
 * POST /api/avaliacoes
 * Body: { id_filme: <uuid>, usuario: <string>, nota: <0 a 10> }
 */
app.post('/api/avaliacoes', async (req, res) => {
    try {
        const { id_filme, usuario, nota } = req.body;
        
        if (!id_filme || !usuario || nota === undefined || nota < 0 || nota > 10) {
            return res.status(400).json({ erro: 'Dados de avaliação inválidos (id_filme, usuario e nota são obrigatórios).' });
        }

        const id_avaliacao = uuidv4();
        const data_avaliacao = new Date();

        // Insere na tabela de consulta principal (avaliacoes_por_filme)
        const queryPorFilme = 'INSERT INTO avaliacoes_por_filme (id_avaliacao, id_filme, usuario, nota, data_avaliacao) VALUES (?, ?, ?, ?, ?)';
        const params = [id_avaliacao, id_filme, usuario, nota, data_avaliacao];
        
        // Insere na tabela para listagem geral (avaliacoes_geral - requisito)
        const queryGeral = 'INSERT INTO avaliacoes_geral (id_avaliacao, id_filme, usuario, nota, data_avaliacao) VALUES (?, ?, ?, ?, ?)';

        await cassandra.execute(queryPorFilme, params, { prepare: true });
        await cassandra.execute(queryGeral, params, { prepare: true }); // Mesmos params

        res.status(201).json({ mensagem: 'Avaliação armazenada.', id_avaliacao });

    } catch (err) {
        console.error('Erro ao armazenar avaliação:', err);
        res.status(500).json({ erro: 'Falha ao armazenar avaliação.' });
    }
});

/**
 * 4. Endpoint: Exibir a lista de avaliações de UM filme (para o Modal)
 * GET /api/avaliacoes/:id_filme
 */
app.get('/api/avaliacoes/:id_filme', async (req, res) => {
    try {
        const id_filme = req.params.id_filme;

        // Query na tabela otimizada para buscar as avaliações de um filme
        const query = 'SELECT usuario, nota, data_avaliacao FROM avaliacoes_por_filme WHERE id_filme = ?';
        const result = await cassandra.execute(query, [id_filme], { prepare: true });
        
        const avaliacoes = result.rows.map(row => ({
            usuario: row.usuario,
            nota: row.nota,
            data: row.data_avaliacao
        }));

        res.json(avaliacoes);
    } catch (err) {
        console.error('Erro ao buscar avaliações por filme:', err);
        res.status(500).json({ erro: 'Falha ao consultar avaliações.' });
    }
});

// Inicializa servidor
app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});