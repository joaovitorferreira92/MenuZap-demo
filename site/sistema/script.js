const botao = document.getElementById("btnCadastrar");
botao.addEventListener("click", function() {
    const nome = document.getElementById("nome").value.trim();
    const resultado = document.getElementById("resultado");
    if (nome === "") {
        alert("Por favor, preencha o nome.");
    } else {
        resultado.textContent = "cliente" + nome + " cadastrado com sucesso!";
    }
    const cpf = document.getElementById("cpf").value.trim();
    const email = document.getElementById("email").value.trim();
    const telefone = document.getElementById("telefone").value.trim();
    console.log(nome);
    console.log(cpf);
    console.log(email);
    console.log(telefone);
});
const marca = document.getElementById("marca");
const modelo = document.getElementById("modelo");

marca.addEventListener("change", function() {
    modelo.innerHTML = '<option value="">Selecione o modelo</option>';

    const modelos = {
        Toyota: ["Corolla", "Yaris", "Hilux", "Etios"],
        Honda: ["Civic", "City", "Fit", "HR-V"],
        Ford: ["Ka", "Fiesta", "Focus", "Ranger"],
        Chevrolet: ["Onix", "Prisma", "Cruze", "Tracker"],
        Volkswagen: ["Gol", "Golf", "Polo", "Jetta", "Nivus"],
        Nissan: ["Versa", "Sentra", "Kicks", "Frontier"],
        Fiat: ["Uno", "Argo", "Mobi", "Pulse", "Toro"],
        Renault: ["Kwid", "Sandero", "Logan", "Duster"],
        Peugeot: ["208", "2008", "3008"]
    };

    const lista = modelos[marca.value];

    if (lista) {
        lista.forEach(function(nomeModelo) {
            const opcao = document.createElement("option");
            opcao.value = nomeModelo;
            opcao.textContent = nomeModelo;
            modelo.appendChild(opcao);
        });
    }
});