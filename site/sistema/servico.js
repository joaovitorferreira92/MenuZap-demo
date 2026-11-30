const btnCadastrar = document.getElementById("btnCadastrar");

btnCadastrar.addEventListener("click", function() {

    const nome = document.getElementById("nomeServico").value;
    const valor = document.getElementById("valorServico").value;
    const descricao = document.getElementById("descricaoServico").value;
    const maoDeObra = document.getElementById("MaodeObra").value;

    if (nome === "" || valor === "") {
        alert("Preencha o nome e o valor do serviço!");
        return;
    }

    const lista = document.getElementById("listaServicos");

    const item = document.createElement("li");

    item.textContent =
        nome + " | Valor: R$ " + valor +
        " | Descrição: " + descricao +
        " | Mão de obra: R$ " + maoDeObra;

    lista.appendChild(item);

    alert("Serviço cadastrado com sucesso!");

});