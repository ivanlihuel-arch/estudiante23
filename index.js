"use strict";

const API_URL = 'http://localhost:4000/alumnos';

// Elementos del DOM
const alumnoForm = document.getElementById('alumno-form');
const tablaAlumnos = document.getElementById('tabla-alumnos');
const formTitle = document.getElementById('form-title');
const alumnoIdInput = document.getElementById('alumno-id');
const btnCancelar = document.getElementById('btn-cancelar');
const inputBusqueda = document.getElementById('buscar-alumno');
const btnExportar = document.getElementById('btn-exportar');

const toast = Swal.mixin({
    toast: true,
    position: 'top-end',
    showConfirmButton: false,
    timer: 2500,
    timerProgressBar: true,
    didOpen: (toastElement) => {
        toastElement.addEventListener('mouseenter', Swal.stopTimer);
        toastElement.addEventListener('mouseleave', Swal.resumeTimer);
    }
});

// Estado local para manejo de datos
let alumnosCache = [];
let alumnosFiltrados = [];
let autoUpdateInterval;

// Cargar alumnos al iniciar la app
document.addEventListener('DOMContentLoaded', () => {
    listarAlumnos();
    iniciarActualizacion();
});

// --- OPERACIONES CRUD ---

// Helper para peticiones API
async function apiRequest(endpoint, options = {}) {
    try {
        const respuesta = await fetch(endpoint, options);
        if (!respuesta.ok) {
            const errorData = await respuesta.json().catch(() => ({}));
            throw new Error(errorData.message || `Error en la solicitud: ${respuesta.status}`);
        }
        return respuesta.status !== 204 ? await respuesta.json() : null;
    } catch (error) {
        // Si el error es de red (servidor apagado), personalizamos el mensaje
        if (error.message === 'Failed to fetch' || error instanceof TypeError) {
            throw new Error('No se pudo conectar con el servidor. Por favor, asegúrate de que json-server esté corriendo en el puerto 4000.');
        }
        throw error;
    }
}

// 1. READ: Listar Alumnos
async function listarAlumnos() {
    try {
        // Deshabilitar botón de exportar mientras se cargan los datos
        btnExportar.disabled = true;

        // Mostrar indicador de carga en la tabla
        tablaAlumnos.innerHTML = `<tr><td colspan="6" class="text-center"><div class="loading-spinner"></div> Cargando datos...</td></tr>`;

        // Ordenamos alfabéticamente por apellido de forma ascendente
        alumnosCache = await apiRequest(`${API_URL}?_sort=apellido&_order=asc`);
        
        // Mantener el filtro actual si el usuario está buscando algo
        const termino = inputBusqueda.value.toLowerCase().trim();
        if (termino) {
            alumnosFiltrados = alumnosCache.filter(alumno => {
                const nombreCompleto = `${alumno.nombre} ${alumno.apellido}`.toLowerCase();
                return nombreCompleto.includes(termino) || 
                       alumno.email.toLowerCase().includes(termino);
            });
        } else {
            alumnosFiltrados = [...alumnosCache];
        }

        renderizarTabla(alumnosFiltrados);
    } catch (error) {
        mostrarMensaje(error.message, 'error');
    } finally {
        // Rehabilitar botón de exportar tras finalizar la carga
        btnExportar.disabled = false;
    }
}

// 2. CREATE / UPDATE: Enviar Formulario
alumnoForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Captura de datos
    const id = alumnoIdInput.value;
    const nombre = document.getElementById('nombre').value.trim();
    const apellido = document.getElementById('apellido').value.trim();
    const edad = parseInt(document.getElementById('edad').value) || 0;
    const email = document.getElementById('email').value.trim();
    const comision = document.getElementById('comision').value.trim();
    const activo = document.getElementById('activo').checked;

    // Validación básica
    if (!nombre || !apellido || !email) {
        mostrarMensaje('Por favor, rellene los campos obligatorios (*).', 'error');
        return;
    }

    const alumnoData = { nombre, apellido, edad, email, comision, activo };
    const btnSubmit = alumnoForm.querySelector('button[type="submit"]');
    const originalBtnText = btnSubmit.textContent;

    try {
        btnSubmit.disabled = true;
        btnSubmit.textContent = 'Guardando...';

        if (id) {
            // Si hay ID, estamos editando (PUT)
            await apiRequest(`${API_URL}/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(alumnoData)
            });
        } else {
            // Si no hay ID, es un nuevo registro (POST)
            await apiRequest(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(alumnoData)
            });
        }

        mostrarMensaje(id ? 'Alumno actualizado con éxito' : 'Alumno agregado con éxito', 'success');
        resetearFormulario();
        inputBusqueda.value = ''; // Limpiar búsqueda para ver el nuevo registro
        listarAlumnos(); // Recargar tabla
    } catch (error) {
        mostrarMensaje(error.message, 'error');
    } finally {
        btnSubmit.disabled = false;
        btnSubmit.textContent = originalBtnText;
    }
});

// 3. DELETE: Eliminar Alumno
async function eliminarAlumno(id) {
    const confirmacion = await Swal.fire({
        title: '¿Estás seguro?',
        text: "Esta acción eliminará al alumno de forma permanente",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    });

    if (confirmacion.isConfirmed) {
        try {
            await apiRequest(`${API_URL}/${id}`, { method: 'DELETE' });
            mostrarMensaje('Alumno eliminado correctamente', 'success');
            listarAlumnos();
        } catch (error) {
            mostrarMensaje(error.message, 'error');
        }
    }
}

// Lógica de Filtrado en tiempo real
inputBusqueda.addEventListener('input', (e) => {
    const termino = e.target.value.toLowerCase().trim();
    
    alumnosFiltrados = alumnosCache.filter(alumno => {
        const nombreCompleto = `${alumno.nombre} ${alumno.apellido}`.toLowerCase();
        return nombreCompleto.includes(termino) || 
               alumno.email.toLowerCase().includes(termino);
    });

    renderizarTabla(alumnosFiltrados);
});

// 4. EXPORT: Generar archivo CSV
btnExportar.addEventListener('click', () => {
    if (alumnosFiltrados.length === 0) {
        mostrarMensaje('No hay datos para exportar', 'error');
        return;
    }

    const headers = ["Nombre", "Apellido", "Edad", "Email", "Comisión", "Estado"];
    const csvRows = [
        headers.join(','), // Encabezados
        ...alumnosFiltrados.map(a => [
            `"${a.nombre}"`,
            `"${a.apellido}"`,
            a.edad,
            `"${a.email}"`,
            `"${a.comision || 'A'}"`,
            a.activo ? "Activo" : "Inactivo"
        ].join(','))
    ].join('\n');

    // Crear el archivo y disparar descarga
    const blob = new Blob(["\ufeff" + csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `alumnos_comision_a_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
});

// --- FUNCIONES AUXILIARES DE INTERFAZ --- 

function renderizarTabla(alumnos) {
    tablaAlumnos.innerHTML = '';
    
    if (alumnos.length === 0) {
        tablaAlumnos.innerHTML = `<tr><td colspan="6" class="text-center">No se encontraron alumnos.</td></tr>`;
        return;
    }

    alumnos.forEach(({ id, nombre, apellido, edad, email, comision, activo }) => {
        const tr = document.createElement('tr');

        // Celda de Alumno (Avatar + Nombre)
        const tdNombre = document.createElement('td');
        tdNombre.innerHTML = `
            <div class="user-info">
                <div class="avatar-small">${nombre[0]}${apellido[0]}</div>
                <span>${nombre} ${apellido}</span>
            </div>
        `;

        // Celdas de texto simple (Seguras contra XSS)
        const celdas = [email, edad > 0 ? `${edad} años` : '-', comision || 'A'];
        
        tr.appendChild(tdNombre);
        celdas.forEach(texto => {
            const td = document.createElement('td');
            td.textContent = texto;
            tr.appendChild(td);
        });

        // Celda de Estado (Badge)
        const tdEstado = document.createElement('td');
        tdEstado.innerHTML = `<span class="badge ${activo ? 'active' : 'inactive'}">${activo ? 'Activo' : 'Inactivo'}</span>`;
        tr.appendChild(tdEstado);

        // Celda de Acciones
        const tdAcciones = document.createElement('td');
        tdAcciones.className = 'actions-cell';
        tdAcciones.innerHTML = `
            <button class="btn-edit-small" title="Editar">✏️</button>
            <button class="btn-delete-small" title="Eliminar">🗑️</button>
        `;
        tdAcciones.querySelector('.btn-edit-small').onclick = () => prepararEdicion(id);
        tdAcciones.querySelector('.btn-delete-small').onclick = () => eliminarAlumno(id);

        tr.appendChild(tdAcciones);
        tablaAlumnos.appendChild(tr);
    });
}

// Cargar datos en el formulario para editar
async function prepararEdicion(id) {
    try {
        // Detener la actualización automática para evitar saltos en la UI mientras se edita
        detenerActualizacion();

        const alumno = await apiRequest(`${API_URL}/${id}`);
        
        // Rellenar formulario
        alumnoIdInput.value = alumno.id;
        document.getElementById('nombre').value = alumno.nombre;
        document.getElementById('apellido').value = alumno.apellido;
        document.getElementById('edad').value = alumno.edad;
        document.getElementById('email').value = alumno.email;
        document.getElementById('comision').value = alumno.comision;
        document.getElementById('activo').checked = alumno.activo;

        // Modificar UI
        formTitle.textContent = 'Editar Alumno';
        btnCancelar.classList.remove('hidden');
        document.getElementById('btn-guardar').textContent = 'Actualizar';
    } catch (error) {
        mostrarMensaje('Error al cargar los datos del alumno: ' + error.message, 'error');
    }
}

// Cancelar edición y limpiar formulario
btnCancelar.addEventListener('click', resetearFormulario);

function resetearFormulario() {
    alumnoForm.reset();
    alumnoIdInput.value = '';
    formTitle.textContent = 'Agregar Nuevo Alumno';
    document.getElementById('btn-guardar').textContent = 'Aceptar';
    btnCancelar.classList.add('hidden');
    
    // Reiniciar la actualización automática al volver al modo de creación
    iniciarActualizacion();
}

// Mostrar mensajes de éxito o error
function mostrarMensaje(texto, tipo = 'success') {
    if (tipo === 'success') {
        toast.fire({
            icon: 'success',
            title: texto
        });
        return;
    }

    Swal.fire({
        title: 'Error',
        text: texto,
        icon: 'error',
        confirmButtonText: 'Aceptar'
    });
}

function iniciarActualizacion() {
    // Limpiamos cualquier intervalo previo para evitar duplicados
    detenerActualizacion();
    autoUpdateInterval = setInterval(listarAlumnos, 30000);
}

function detenerActualizacion() {
    clearInterval(autoUpdateInterval);
}