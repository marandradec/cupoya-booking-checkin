# //APORTE: MORA
require "spec_helper"

RSpec.describe CupoYa::FirmadorTickets do
  let(:firmador) { described_class.new(secreto: SECRETO_DE_PRUEBA) }

  describe "#emitir" do
    it "genera códigos con el formato CY-XXXX-XXXX-YYYY-YYYY" do
      expect(firmador.emitir(7)).to match(/\ACY(-[0-9A-HJKMNP-TV-Z]{4}){4}\z/)
    end

    it "genera códigos únicos en 5000 emisiones" do
      codigos = Array.new(5000) { firmador.emitir(1) }
      expect(codigos.uniq.size).to eq(5000)
    end
  end

  describe "#validar" do
    it "acepta un código emitido para el mismo evento" do
      codigo = firmador.emitir(7)
      resultado = firmador.validar(codigo, 7)
      expect(resultado.valido).to be(true)
      expect(resultado.codigo_normalizado).to eq(codigo)
    end

    it "rechaza el código si se usa en otro evento" do
      codigo = firmador.emitir(7)
      resultado = firmador.validar(codigo, 8)
      expect(resultado.valido).to be(false)
      expect(resultado.motivo).to eq("firma_invalida")
    end

    it "rechaza un código con la firma manipulada" do
      codigo = firmador.emitir(7)
      ultimo = codigo[-1] == "0" ? "1" : "0"
      expect(firmador.validar(codigo[0..-2] + ultimo, 7).valido).to be(false)
    end

    it "rechaza códigos firmados con otro secreto" do
      otro = described_class.new(secreto: "z9y8x7w6" * 8)
      expect(firmador.validar(otro.emitir(7), 7).valido).to be(false)
    end

    it "rechaza formatos inválidos sin lanzar excepciones" do
      ["", "hola", "CY-1234", "A" * 64, "'; DROP TABLE tickets;--"].each do |basura|
        resultado = firmador.validar(basura, 7)
        expect(resultado.valido).to be(false)
        expect(resultado.motivo).to eq("formato_invalido")
      end
    end

    it "tolera minúsculas, espacios y guiones faltantes al digitar" do
      codigo = firmador.emitir(7)
      digitado = "  " + codigo.downcase.delete("-") + " "
      resultado = firmador.validar(digitado, 7)
      expect(resultado.valido).to be(true)
      expect(resultado.codigo_normalizado).to eq(codigo)
    end
  end

  describe ".new" do
    it "exige un secreto de al menos 32 caracteres" do
      expect { described_class.new(secreto: "corto") }.to raise_error(ArgumentError)
    end

    it "rechaza el valor de ejemplo del .env.example" do
      expect { described_class.new(secreto: "cambia_esto_" + "x" * 40) }.to raise_error(ArgumentError)
    end
  end
end
