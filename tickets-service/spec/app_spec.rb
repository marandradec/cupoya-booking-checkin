# //APORTE: MORA
require "spec_helper"

RSpec.describe CupoYa::ServicioTickets do
  def app
    described_class
  end

  before(:all) do
    described_class.configurar(
      firmador: CupoYa::FirmadorTickets.new(secreto: SECRETO_DE_PRUEBA),
      token_servicio: TOKEN_DE_PRUEBA
    )
  end

  let(:cabeceras) do
    { "CONTENT_TYPE" => "application/json", "HTTP_AUTHORIZATION" => "Bearer #{TOKEN_DE_PRUEBA}" }
  end

  def publicar(ruta, cuerpo, extra = {})
    post ruta, cuerpo.is_a?(String) ? cuerpo : cuerpo.to_json, cabeceras.merge(extra)
  end

  def json
    JSON.parse(last_response.body)
  end

  it "GET /salud responde sin token" do
    get "/salud"
    expect(last_response.status).to eq(200)
    expect(json).to eq("estado" => "ok")
  end

  describe "autenticación de servicio" do
    it "rechaza solicitudes sin token" do
      post "/tickets", { evento_id: 1 }.to_json, "CONTENT_TYPE" => "application/json"
      expect(last_response.status).to eq(401)
    end

    it "rechaza un token incorrecto" do
      publicar "/tickets", { evento_id: 1 }, "HTTP_AUTHORIZATION" => "Bearer incorrecto"
      expect(last_response.status).to eq(401)
      expect(json.dig("error", "codigo")).to eq("no_autorizado")
    end
  end

  describe "POST /tickets" do
    it "emite un código firmado (201) con cabeceras de seguridad" do
      publicar "/tickets", { evento_id: 5 }
      expect(last_response.status).to eq(201)
      expect(json["codigo"]).to match(/\ACY(-[0-9A-Z]{4}){4}\z/)
      expect(json["evento_id"]).to eq(5)
      expect(last_response.headers["X-Content-Type-Options"]).to eq("nosniff")
      expect(last_response.headers["Cache-Control"]).to eq("no-store")
    end

    it "rechaza evento_id inválido (cadena, cero, negativo, decimal, booleano, ausente)" do
      ["5", 0, -3, 1.5, true, nil].each do |malo|
        publicar "/tickets", { evento_id: malo }
        expect(last_response.status).to eq(400), "debió rechazar #{malo.inspect}"
      end
    end

    it "rechaza JSON mal formado, arreglos y tipos de contenido incorrectos" do
      publicar "/tickets", "{no es json"
      expect(last_response.status).to eq(400)
      publicar "/tickets", "[1,2,3]"
      expect(last_response.status).to eq(400)
      publicar "/tickets", { evento_id: 1 }, "CONTENT_TYPE" => "text/plain"
      expect(last_response.status).to eq(415)
    end

    it "rechaza cuerpos demasiado grandes" do
      publicar "/tickets", { evento_id: 1, relleno: "x" * 5000 }
      expect(last_response.status).to eq(413)
    end
  end

  describe "POST /tickets/validate" do
    it "valida únicamente la firma de un código emitido" do
      publicar "/tickets", { evento_id: 9 }
      codigo = json["codigo"]

      publicar "/tickets/validate", { codigo: codigo.downcase, evento_id: 9 }
      expect(last_response.status).to eq(200)
      expect(json).to eq("valido" => true, "codigo_normalizado" => codigo)
    end

    it "marca como inválido un código de otro evento" do
      publicar "/tickets", { evento_id: 9 }
      publicar "/tickets/validate", { codigo: json["codigo"], evento_id: 10 }
      expect(last_response.status).to eq(200)
      expect(json["valido"]).to be(false)
    end

    it "responde 400 si falta el código" do
      publicar "/tickets/validate", { evento_id: 9 }
      expect(last_response.status).to eq(400)
    end
  end

  it "no guarda estado: dos validaciones del mismo código dan el mismo resultado" do
    publicar "/tickets", { evento_id: 3 }
    codigo = json["codigo"]
    2.times do
      publicar "/tickets/validate", { codigo: codigo, evento_id: 3 }
      expect(json["valido"]).to be(true)
    end
  end

  it "responde 404 en JSON para rutas inexistentes" do
    get "/no-existe", {}, "HTTP_AUTHORIZATION" => "Bearer #{TOKEN_DE_PRUEBA}"
    expect(last_response.status).to eq(404)
    expect(json.dig("error", "codigo")).to eq("no_encontrado")
  end
end
